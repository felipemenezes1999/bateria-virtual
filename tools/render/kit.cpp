// Renderizador da bateria: modela cada kit em 3D e gera, por traçado de raios, uma imagem por peça (com transparência), uma por ferragem e o cenário.
// Compilar: g++ -O3 -march=native -ffast-math -pthread kit.cpp -o kit      Uso: ./kit <kit> <land|port> <saida> <amostras> <escala> [filtro]
// Unidades: centímetros. x = direita, y = cima, z = em direção ao público.
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <vector>
#include <string>
#include <map>
#include <thread>
#include <atomic>
#include <algorithm>
#include <functional>
using namespace std;
typedef float F; const F PI=3.14159265f;
struct V{F x=0,y=0,z=0;V(){}V(F a):x(a),y(a),z(a){}V(F a,F b,F c):x(a),y(b),z(c){}
 V operator+(V b)const{return{x+b.x,y+b.y,z+b.z};}V operator-(V b)const{return{x-b.x,y-b.y,z-b.z};}V operator*(V b)const{return{x*b.x,y*b.y,z*b.z};}V operator*(F s)const{return{x*s,y*s,z*s};}V operator-()const{return{-x,-y,-z};}
 V&operator+=(V b){x+=b.x;y+=b.y;z+=b.z;return*this;}F operator[](int i)const{return i==0?x:i==1?y:z;}};
F dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}V cross(V a,V b){return{a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}F len(V a){return sqrtf(dot(a,a));}V norm(V a){return a*(1/max(len(a),1e-12f));}
V mix(V a,V b,F t){return a*(1-t)+b*t;}F cl(F x,F a=0,F b=1){return x<a?a:x>b?b:x;}F sst(F a,F b,F x){x=cl((x-a)/(b-a));return x*x*(3-2*x);}
struct Rng{uint64_t s;F operator()(){s^=s<<13;s^=s>>7;s^=s<<17;return((s>>40)&0xffffff)/16777216.f;}};
F hs(int x,int y,int z){uint32_t h=x*374761393u+y*668265263u+z*2147483647u;h=(h^(h>>13))*1274126177u;h^=h>>16;return(h&0xffffff)/16777216.f;}
F noise(V p){int x=floorf(p.x),y=floorf(p.y),z=floorf(p.z);F a=p.x-x,b=p.y-y,c=p.z-z;a=a*a*(3-2*a);b=b*b*(3-2*b);c=c*c*(3-2*c);
 auto L=[](F u,F v,F t){return u+(v-u)*t;};return L(L(L(hs(x,y,z),hs(x+1,y,z),a),L(hs(x,y+1,z),hs(x+1,y+1,z),a),b),L(L(hs(x,y,z+1),hs(x+1,y,z+1),a),L(hs(x,y+1,z+1),hs(x+1,y+1,z+1),a),b),c);}
F fbm(V p,int o=5){F s=0,a=.5;for(int i=0;i<o;i++){s+=a*noise(p);p=p*2.03f+V(17.1f,3.7f,9.2f);a*=.5f;}return s;}
struct Fr{V o,X{1,0,0},Y{0,1,0},Z{0,0,1};V pt(V p)const{return o+X*p.x+Y*p.y+Z*p.z;}V d(V p)const{return X*p.x+Y*p.y+Z*p.z;}V in(V p)const{p=p-o;return{dot(p,X),dot(p,Y),dot(p,Z)};}};
// referencial em o, com o eixo Y apontando para 'up'
Fr along(V o,V up){Fr f;f.o=o;f.Y=norm(up);V a=fabsf(f.Y.x)>.9f?V(0,0,1):V(1,0,0);f.Z=norm(cross(a,f.Y));f.X=cross(f.Y,f.Z);return f;}
enum Tex{T0,SPARK,WOOD,PEARL,CYM,COAT,MESH,LOGO,PLANK,STONE,CONC,CARPET,WIN,VELVET,SHELF,CLEARH};
struct Mat{V c;F metal=0,rough=.3,coat=0,crough=.03;int tex=T0;V c2;V emit;F p=0;};
vector<Mat> M;vector<Fr> O;int addM(Mat m){M.push_back(m);return M.size()-1;}
struct Tri{V a,e1,e2,n0,n1,n2;int m,o;};
struct Part{string name;vector<Tri>t;V sort;bool room=false;};
vector<Part> P;Part*cur;
void tri(V a,V b,V c,V na,V nb,V nc,int m,int o){if(len(cross(b-a,c-a))<1e-7f)return;cur->t.push_back({a,b-a,c-a,na,nb,nc,m,o});}
int obj(Fr f){O.push_back(f);return O.size()-1;}
// superfície de revolução em torno de Y; perfil (r,y); quinas são separadas quando o ângulo é forte
void lathe(Fr f,vector<pair<F,F>>pr,int m,int seg=96,int ob=-1,F a0=0,F a1=2*PI){int o=ob<0?obj(f):ob;int n=pr.size();vector<V>sn(n-1);for(int i=0;i+1<n;i++){F dr=pr[i+1].first-pr[i].first,dy=pr[i+1].second-pr[i].second,l=max(hypotf(dr,dy),1e-9f);sn[i]=V(dy/l,-dr/l,0);}
 auto nr=[&](int i,int s){V q=sn[s];int k=s==i?i-1:i;if(k>=0&&k<n-1&&dot(sn[k],q)>.8f)q=norm(q+sn[k]);return q;};
 for(int i=0;i+1<n;i++){V n0=nr(i,i),n1=nr(i+1,i);for(int j=0;j<seg;j++){F t0=a0+(a1-a0)*j/seg,t1=a0+(a1-a0)*(j+1)/seg;V c0(cosf(t0),0,sinf(t0)),c1(cosf(t1),0,sinf(t1));auto pt=[&](int k,V c){return f.pt(V(c.x*pr[k].first,pr[k].second,c.z*pr[k].first));};auto nn=[&](V q,V c){return f.d(V(c.x*q.x,q.y,c.z*q.x));};
  V A=pt(i,c0),B=pt(i,c1),C=pt(i+1,c1),D=pt(i+1,c0);tri(A,B,C,nn(n0,c0),nn(n0,c1),nn(n1,c1),m,o);tri(A,C,D,nn(n0,c0),nn(n1,c1),nn(n1,c0),m,o);}}}
void cyl(V a,V b,F r,int m,F r2=-1,int seg=20){if(r2<0)r2=r;F h=len(b-a),e=min(r,r2)*.25f;lathe(along(a,b-a),{{0,0},{r-e,0},{r,e},{r2,h-e},{r2-e,h},{0,h}},m,seg);}
void cap(V a,V b,F r,int m,int seg=16){F h=len(b-a);vector<pair<F,F>>p;for(int i=0;i<=5;i++){F t=PI/2*i/5;p.push_back({r*sinf(t),r-r*cosf(t)-r});}for(int i=0;i<=5;i++){F t=PI/2*i/5;p.push_back({r*cosf(t),h+r*sinf(t)});}lathe(along(a,b-a),p,m,seg);}
void ball(V c,F r,int m){cap(c,c+V(0,.001f,0),r,m,20);}
void box(Fr f,V h,int m){int o=obj(f);for(int a=0;a<3;a++)for(int s=-1;s<=1;s+=2){V n(a==0?s:0,a==1?s:0,a==2?s:0),u(a==1?1:0,a==2?1:0,a==0?1:0),w=cross(n,u);auto q=[&](F i,F j){return f.pt((n+u*i+w*j)*h);};V N=f.d(n);tri(q(-1,-1),q(1,-1),q(1,1),N,N,N,m,o);tri(q(-1,-1),q(1,1),q(-1,1),N,N,N,m,o);}}
void torus(Fr f,F R,F r,int m,int seg=96,F a0=0,F a1=2*PI){vector<pair<F,F>>p;for(int i=0;i<=14;i++){F t=2*PI*i/14;p.push_back({R+r*cosf(t),r*sinf(t)});}lathe(f,p,m,seg,-1,a0,a1);}
void bez(V a,V b,V c,F r,int m){V p=a;for(int i=1;i<=8;i++){F t=i/8.f;V q=a*((1-t)*(1-t))+b*(2*t*(1-t))+c*(t*t);cap(p,q,r,m,14);p=q;}}
// ---- BVH
struct Nd{V lo,hi;int l,n;};struct Bvh{vector<Nd>nd;vector<Tri>t;
 void build(vector<Tri>s){t=move(s);if(t.empty())return;vector<V>c(t.size());for(size_t i=0;i<t.size();i++)c[i]=t[i].a+(t[i].e1+t[i].e2)*(1/3.f);vector<int>ix(t.size());for(size_t i=0;i<ix.size();i++)ix[i]=i;nd.reserve(t.size()*2);nd.push_back({});rec(0,0,t.size(),ix,c);vector<Tri>q(t.size());for(size_t i=0;i<ix.size();i++)q[i]=t[ix[i]];t.swap(q);}
 static void gr(V&lo,V&hi,V p){lo={min(lo.x,p.x),min(lo.y,p.y),min(lo.z,p.z)};hi={max(hi.x,p.x),max(hi.y,p.y),max(hi.z,p.z)};}
 static F ar(V lo,V hi){V d=hi-lo;return d.x*d.y+d.y*d.z+d.z*d.x;}
 void rec(int k,int b,int e,vector<int>&ix,vector<V>&c){V lo(1e9f),hi(-1e9f),cl0(1e9f),ch(-1e9f);for(int i=b;i<e;i++){Tri&q=t[ix[i]];gr(lo,hi,q.a);gr(lo,hi,q.a+q.e1);gr(lo,hi,q.a+q.e2);gr(cl0,ch,c[ix[i]]);}nd[k].lo=lo-V(1e-3f);nd[k].hi=hi+V(1e-3f);
  int n=e-b;V d=ch-cl0;int ax=d.x>d.y?(d.x>d.z?0:2):(d.y>d.z?1:2);if(n<=4||d[ax]<1e-6f){nd[k].l=b;nd[k].n=n;return;}
  F best=1e30;int bs=-1,ba=0;const int B=12;for(ax=0;ax<3;ax++){if(d[ax]<1e-6f)continue;V l[B],h[B];int cn[B]={};for(int i=0;i<B;i++){l[i]=V(1e9f);h[i]=V(-1e9f);}for(int i=b;i<e;i++){int j=min(B-1,int((c[ix[i]][ax]-cl0[ax])/d[ax]*B));Tri&q=t[ix[i]];cn[j]++;gr(l[j],h[j],q.a);gr(l[j],h[j],q.a+q.e1);gr(l[j],h[j],q.a+q.e2);}
   F ra[B];int rn[B];V L(1e9f),H(-1e9f);int s=0;for(int i=B-1;i>0;i--){if(cn[i]){gr(L,H,l[i]);gr(L,H,h[i]);}s+=cn[i];ra[i]=s?ar(L,H):0;rn[i]=s;}L=V(1e9f);H=V(-1e9f);s=0;for(int i=0;i<B-1;i++){if(cn[i]){gr(L,H,l[i]);gr(L,H,h[i]);}s+=cn[i];if(!s||!rn[i+1])continue;F co=s*ar(L,H)+rn[i+1]*ra[i+1];if(co<best){best=co;bs=i;ba=ax;}}}
  int m;if(bs<0)m=(b+e)/2;else m=partition(ix.begin()+b,ix.begin()+e,[&](int i){return min(B-1,int((c[i][ba]-cl0[ba])/d[ba]*B))<=bs;})-ix.begin();if(m==b||m==e)m=(b+e)/2;
  int l=nd.size();nd.push_back({});nd.push_back({});nd[k].l=l;nd[k].n=0;rec(l,b,m,ix,c);rec(l+1,m,e,ix,c);}
 bool hit(V o,V d,F&T,int&id,F&U,F&W,bool any=false)const{if(nd.empty())return false;V iv(1/d.x,1/d.y,1/d.z);int st[64],sp=0;st[sp++]=0;bool ok=false;auto bx=[&](const Nd&n){F a=(n.lo.x-o.x)*iv.x,b=(n.hi.x-o.x)*iv.x,t0=min(a,b),t1=max(a,b);a=(n.lo.y-o.y)*iv.y;b=(n.hi.y-o.y)*iv.y;t0=max(t0,min(a,b));t1=min(t1,max(a,b));a=(n.lo.z-o.z)*iv.z;b=(n.hi.z-o.z)*iv.z;t0=max(t0,min(a,b));t1=min(t1,max(a,b));return t1>=max(t0,0.f)&&t0<T?t0:1e30f;};
  if(bx(nd[0])>1e29f)return false;while(sp){const Nd&n=nd[st[--sp]];if(n.n){for(int i=n.l;i<n.l+n.n;i++){const Tri&q=t[i];V p=cross(d,q.e2);F dt=dot(q.e1,p);if(fabsf(dt)<1e-9f)continue;F v=1/dt;V s=o-q.a;F u=dot(s,p)*v;if(u<0||u>1)continue;V r=cross(s,q.e1);F w=dot(d,r)*v;if(w<0||u+w>1)continue;F x=dot(q.e2,r)*v;if(x>1e-3f&&x<T){T=x;id=i;U=u;W=w;ok=true;if(any)return true;}}}
   else{F a=bx(nd[n.l]),b=bx(nd[n.l+1]);if(a<b){if(b<1e29f)st[sp++]=n.l+1;if(a<1e29f)st[sp++]=n.l;}else{if(a<1e29f)st[sp++]=n.l;if(b<1e29f)st[sp++]=n.l+1;}}}return ok;}};
Bvh all;int ROOM0=0,ROOM1=0;
// ---- luzes de área (retângulos), invisíveis para a câmera
struct Li{V c,u,v,n,e;F A;};vector<Li>L;void light(V c,V to,F w,F h,V e){Li l;l.c=c;l.n=norm(to-c);V a=fabsf(l.n.y)>.95f?V(1,0,0):V(0,1,0);V u=norm(cross(a,l.n));l.u=u*(w/2);l.v=cross(l.n,u)*(h/2);l.e=e;l.A=w*h;L.push_back(l);}
V envA,envB;V env(V d){return mix(envA,envB,cl(d.y*.5f+.5f));}
vector<unsigned char>logo;int LN=768;F lg(F u,F v){int x=(u*.5f+.5f)*LN,y=(.5f-v*.5f)*LN;if(x<0||y<0||x>=LN||y>=LN)return 0;return logo.empty()?0:logo[y*LN+x]/255.f;}
void onb(V n,V&a,V&b){a=norm(fabsf(n.x)>.7f?cross(n,V(0,1,0)):cross(n,V(1,0,0)));b=cross(n,a);}
struct S{V c;F metal,rough,coat,crough;V emit;V n;F an=0;V ax;};
S surf(const Mat&m,V p,V n,const Fr&f){S s{m.c,m.metal,m.rough,m.coat,m.crough,m.emit,n};V q=f.in(p);
 switch(m.tex){
 case SPARK:{F k=5.5f;V g=q*k;int x=floorf(g.x),y=floorf(g.y),z=floorf(g.z);F a=hs(x,y,z),b=hs(x+7,y+3,z),c=hs(x,y+11,z+5);V j(a-.5f,b-.5f,c-.5f);s.n=norm(n+j*.75f);s.c=mix(m.c,m.c2,a*a);s.metal=1;s.rough=.22f;break;}
 case WOOD:{F a=atan2f(q.z,q.x);V g(a*3.2f,q.y*.09f,m.p);F w=fbm(V(a*9+fbm(g*2)*5,q.y*.22f,m.p+2));F r=fabsf(sinf((w*7+a*2.2f)*3));F fi=noise(V(a*160,q.y*.8f,3));s.c=mix(m.c,m.c2,cl(r*.75f+fi*.3f-.1f));break;}
 case PEARL:{V g=q*.16f;F w=fbm(g+V(fbm(g*1.7f)*3.2f,fbm(g*1.3f+V(5))*3.2f,0));s.c=mix(m.c,m.c2,sst(.3f,.75f,w));s.metal=.75f;V j(noise(g*5)-.5f,noise(g*5+V(9))-.5f,noise(g*5+V(21))-.5f);s.n=norm(n+j*.55f);s.rough=.28f;break;}
 case CYM:{F r=hypotf(q.x,q.z);V rd=norm(V(q.x,0,q.z)+V(1e-5f,0,0));s.an=1;s.ax=f.d(rd);F gv=noise(V(r*9,1,m.p))*.5f+noise(V(r*23,5,m.p))*.5f;F pat=fbm(V(q.x*.12f,m.p,q.z*.12f));F ham=0;V j(0);if(m.p>1){V h=V(q.x*.42f,m.p,q.z*.42f);j=V(noise(h)-.5f,0,noise(h+V(33))-.5f);ham=1;}
  s.n=norm(n+f.d(j)*(.16f*ham));s.c=mix(m.c,m.c2,cl((gv-.5f)*1.5f+.5f+(pat-.45f)*1.7f*m.coat));s.coat=0;s.rough=m.rough*(.75f+.6f*gv);break;}
 case COAT:{F r=hypotf(q.x,q.z);F g=noise(V(q.x*7,0,q.z*7));F wear=sst(.52f,.75f,fbm(V(q.x*.35f,m.p,q.z*.35f)))*sst(m.p*.62f,m.p*.1f,r);s.c=m.c*(.93f+.09f*g)*(1-.22f*wear);if(m.p>0)s.c=s.c*(1-.35f*sst(m.p*.93f,m.p,r));break;}
 case MESH:{F a=(q.x+q.z)*4,b=(q.x-q.z)*4;F h=sst(.25f,.5f,fabsf(fmodf(fabsf(a),1)-.5f))*sst(.25f,.5f,fabsf(fmodf(fabsf(b),1)-.5f));s.c=m.c*(1-.35f*h);break;}
 case CLEARH:{F r=hypotf(q.x,q.z);s.c=r<m.p*.36f?V(.012f):m.c;s.crough=r<m.p*.36f?.18f:.04f;break;}
 case LOGO:{F k=lg(q.x/m.p,-q.z/m.p);F st=fbm(V(q.x*.12f,2,q.z*.12f),4);s.c=mix(m.c*(.82f+.36f*st),m.c2,k);break;}
 case PLANK:{F w=11;int i=floorf(p.x/w);F z=p.z+hs(i,3,1)*300;int k=floorf(z/130);F id=hs(i,k,9);F gx=p.x/w-i,gz=z/130-k;F gr=fbm(V(p.x*.9f+id*40,id*9,z*.045f))+.35f*noise(V(p.x*5,id*7,z*.09f));F gap=sst(0,.022f,gx)*sst(1,.978f,gx)*sst(0,.003f,gz)*sst(1,.997f,gz);s.c=mix(m.c,m.c2,cl(gr*1.1f-.25f+(id-.5f)*.5f))*(.35f+.65f*gap);s.crough=.10f+.22f*fbm(V(p.x*.05f,1,p.z*.05f));s.coat=m.coat*gap;s.n=norm(n+V(noise(V(p.x*2,0,p.z*.1f))-.5f,0,0)*.02f);break;}
 case STONE:{F sx=p.x*.036f,sy=p.y*.075f;sx+=fbm(V(sx*2,sy*2,1))*.45f;sy+=fbm(V(sx*2,sy*2,7))*.45f;int cx=floorf(sx),cy=floorf(sy);F d1=9,d2=9;int id=0;for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++){F px=cx+a+.15f+.7f*hs(cx+a,cy+b,1)-sx,py=cy+b+.15f+.7f*hs(cx+a,cy+b,2)-sy;F d=hypotf(px,py);if(d<d1){d2=d1;d1=d;id=(cx+a)*31+(cy+b)*17;}else if(d<d2)d2=d;}F e=sst(.02f,.16f,d2-d1);F g=fbm(V(p.x*.11f,p.y*.11f,id));s.c=mix(V(.05f,.035f,.028f),mix(m.c,m.c2,cl(hs(id,1,1)*.8f+g*.5f-.15f)),e);V j(noise(V(p.x*.3f,p.y*.3f,id))-.5f,noise(V(p.x*.3f,p.y*.3f,id+9))-.5f,0);s.n=norm(n+j*.9f*e);if(p.y>m.p){s.c=V(.02f,.016f,.015f);s.n=n;}break;}
 case CONC:{F g=fbm(V(p.x*.018f,p.y*.018f,p.z*.018f),6),h=fbm(V(p.x*.12f,p.y*.12f,p.z*.12f));F cr=sst(.02f,.0f,fabsf(fbm(V(p.x*.012f,p.y*.012f,p.z*.012f+4))-.5f));s.c=mix(m.c,m.c2,cl(g*1.5f-.3f+h*.3f))*(1-.5f*cr);s.crough=.12f+.5f*sst(.4f,.6f,g);break;}
 case CARPET:{F e=min(min(q.x+m.p,m.p-q.x),min(q.z+75,75-q.z));V a=m.c;F r=hypotf(fmodf(fabsf(q.x)+200,24)-12,fmodf(fabsf(q.z)+200,24)-12);if(e>16)a=mix(a,m.c2,sst(.4f,-.4f,fabsf(r-7)-1.1f)+sst(.4f,-.4f,r-2.4f));if(e<16&&e>13)a=m.c2;if(e<11&&e>5)a=mix(m.c*.35f,m.c2,fmodf(fabsf(q.x+q.z)+500,8)<2.5f?.8f:0);s.c=a*(.65f+.7f*noise(V(q.x*4,0,q.z*4)));break;}
 case WIN:{F wx=62,wy=54;F a=fmodf(p.x+620+wx/2,wx)/wx,b=fmodf(p.y+540-20,wy)/wy;F fr=sst(.0f,.03f,a)*sst(1,.97f,a)*sst(0,.035f,b)*sst(1,.965f,b);F big=fmodf(p.x+930+93,186)/186;bool wall=big<.10f||big>.90f||p.y<92||p.y>330;F g=fbm(V(p.x*.02f,p.y*.02f,3));if(wall){F br=fbm(V(p.x*.05f,p.y*.05f,1));s.c=mix(V(.07f,.065f,.06f),V(.17f,.15f,.13f),br);s.emit=V(0);}else{s.c=V(.02f);s.emit=mix(m.emit*.35f,m.emit,cl(g*1.6f-.25f+(p.y-92)/420))*(fr*(.7f+.5f*hs(floorf((p.x+651)/wx),floorf((p.y+520)/wy),4)));}break;}
 case VELVET:{F g=noise(V(p.x*.9f,p.y*.05f,1));s.c=m.c*(.8f+.4f*g);break;}
 case SHELF:{break;}
 }return s;}
const Li&pickL(V p,F u,F&pk){F w[24],S=0;int n=L.size();for(int i=0;i<n;i++){V d=p-L[i].c;F c=dot(d,L[i].n);w[i]=c<=0?0:max(L[i].e.x,max(L[i].e.y,L[i].e.z))*L[i].A*(c/len(d)+.05f)/dot(d,d);S+=w[i];}if(S<=0){pk=1;return L[0];}u*=S;int i=0;for(;i<n-1;i++){if(u<w[i])break;u-=w[i];}pk=max(w[i]/S,1e-6f);return L[i];}
V trace(V o,V d,Rng&R,const Bvh*pr,F*alpha,V*aA=0,V*aN=0){V T(1),C(0);bool spec=true;if(alpha)*alpha=1;
 for(int k=0;k<7;k++){F t=1e9f,u,w;int id=-1;const Bvh&B=(k==0&&pr)?*pr:all;bool h=B.hit(o,d,t,id,u,w);
  if(k&&spec){F lt=t;const Li*q=0;for(auto&l:L){F dn=dot(d,l.n);if(dn>-1e-4f)continue;F x=dot(l.c-o,l.n)/dn;if(x<1e-3f||x>lt)continue;V p=o+d*x-l.c;if(fabsf(dot(p,l.u))>dot(l.u,l.u)||fabsf(dot(p,l.v))>dot(l.v,l.v))continue;lt=x;q=&l;}if(q){V p=o+d*lt-q->c;F a=fabsf(dot(p,q->u))/dot(q->u,q->u),b=fabsf(dot(p,q->v))/dot(q->v,q->v);F ed=sst(1,.7f,a)*sst(1,.7f,b);C+=T*q->e*(.35f+.65f*ed);break;}}
  if(!h){if(k==0&&alpha)*alpha=0;else C+=T*env(d);break;}
  const Tri&q=B.t[id];V p=o+d*t,gn=norm(cross(q.e1,q.e2)),n=norm(q.n0*(1-u-w)+q.n1*u+q.n2*w);if(dot(gn,d)>0)gn=-gn;if(dot(n,gn)<0)n=-n;const Mat&m=M[q.m];S s=surf(m,p,n,O[q.o]);if(k&&spec&&q.m>=ROOM0&&q.m<ROOM1){F g=(s.c.x+s.c.y+s.c.z)/3;V w=V(1,1.02f,1.06f)*g;s.c=mix(s.c,w,.8f)*1.5f;s.emit=mix(s.emit,V((s.emit.x+s.emit.y+s.emit.z)/3),.6f);}   // reflexo do cenário menos saturado: o cromado continua prateado
if(k==0||spec)C+=T*s.emit;if(k==0&&aA){*aA=s.c;*aN=s.n;}
  if(dot(s.n,d)>-.02f)s.n=norm(s.n-d*(dot(s.n,d)+.04f));
  auto gls=[&](V N,F r,F r2,V ax)->V{F e1=R(),e2=2*PI*R(),g=sqrtf(-2*logf(max(e1,1e-6f)))*.62f;V a,b;if(r2!=r){a=norm(ax-N*dot(ax,N));b=cross(N,a);}else onb(N,a,b);V H=norm(N+a*(r*g*cosf(e2))+b*(r2*g*sinf(e2)));if(dot(H,d)>0)H=-H;V x=d-H*(2*dot(d,H));if(dot(x,gn)<=1e-3f)x=norm(x+gn*(.02f-dot(x,gn)*1.0f));return norm(x);};
  F cs=cl(-dot(n,d));if(s.coat>0){F f=(.04f+.96f*powf(1-cs,5))*s.coat,pf=cl(f,.12f,.9f);if(R()<pf){T=T*(f/pf);d=gls(n,s.crough,s.crough,V(0));o=p+gn*1e-3f;spec=true;continue;}T=T*((1-f)/(1-pf));}
  if(s.metal>0&&R()<s.metal){F r=s.rough*s.rough*1.6f;cs=cl(-dot(s.n,d));V fr=s.c+(V(1)-s.c)*powf(1-cs,5);T=T*fr;d=s.an?gls(s.n,.24f+r,.035f+r*.6f,s.ax):gls(s.n,r,r,V(0));o=p+gn*1e-3f;spec=true;}
  else{T=T*s.c;o=p+gn*1e-3f;for(int i=0;i<2;i++){F pk=0;const Li&l=pickL(o,R(),pk);V x=l.c+l.u*(2*R()-1)+l.v*(2*R()-1)-o;F D=len(x);x=x*(1/D);F a=dot(x,s.n),b=-dot(x,l.n);if(a<=0||b<=0||dot(x,gn)<=0)continue;F tt=D-1e-2f,uu,ww;int ii;if(all.hit(o,x,tt,ii,uu,ww,true))continue;V e=T*l.e*(a*b*l.A/(D*D*PI)/(2*pk));C+=V(min(e.x,9.f),min(e.y,9.f),min(e.z,9.f));}
   F r1=2*PI*R(),r2=R(),r=sqrtf(r2);V a,b;onb(s.n,a,b);d=norm(a*(r*cosf(r1))+b*(r*sinf(r1))+s.n*sqrtf(1-r2));if(dot(d,gn)<=0)break;spec=false;}
  if(k>2){F pc=min(.95f,max(T.x,max(T.y,T.z)));if(R()>pc)break;T=T*(1/pc);}}
 F mx=max(C.x,max(C.y,C.z));if(mx>14)C=C*(14/mx);return C;}
// ================= MODELOS =================
int CH,BLK,RUB,FELT,SHELL,HOOPW,HEADT,SNSH,HOOP,CYMT,LOGOH,BOTH,INN,CHR2;string kitn;bool port;
struct Info{string name;V c,a,b;F h;V c2;bool twin=false;};vector<Info>I;
void part(string n,V s){P.push_back({n,{},s});cur=&P.back();}
void info(string n,Fr f,F r,F h=0){I.push_back({n,f.o,f.X*r,f.Z*r,h,V()});}
void hoop(Fr f,F r,int m,bool fl=true){lathe(f,{{r+.15f,-1.7f},{r+1.0f,-1.7f},{r+1.05f,-1.35f},{r+.55f,-1.1f},{r+.5f,.55f},{r+1.0f,.75f},{r+1.0f,1.0f},{r+.3f,1.05f},{r+.12f,.6f},{r+.12f,-1.7f}},m,160);}
void shellm(Fr f,F r,F h,int m){lathe(f,{{r,0},{r,-h}},m,160);lathe(f,{{r-.6f,-h},{r-.6f,0}},INN,64);}
void lug(Fr f,F r,F y,F a,int m,F s=1){V c(cosf(a),0,sinf(a));V p=c*(r+1.0f);Fr g=f;g.o=f.pt(p+V(0,y,0));g.X=f.d(c);g.Z=f.d(cross(c,V(0,1,0)));cap(g.pt({0,-1.9f*s,0}),g.pt({0,1.9f*s,0}),.85f*s,m,18);cyl(g.pt({-1.1f,0,0}),g.pt({.1f,0,0}),1.05f*s,m);ball(g.pt({.55f*s,0,0}),.45f*s,m);}
void rodv(Fr f,F r,F y0,F y1,F a,int m){V c(cosf(a)*(r+1.25f),0,sinf(a)*(r+1.25f));cyl(f.pt(c+V(0,y0,0)),f.pt(c+V(0,y1,0)),.28f,m,-1,10);F t=y0>y1?y0:y1,b=y0>y1?y1:y0;(void)b;cyl(f.pt(c+V(0,t-.2f,0)),f.pt(c+V(0,t+1.3f,0)),.42f,m,-1,8);Fr g=f;g.o=f.pt(c*(.99f)+V(0,t-1.1f,0));V d(cosf(a),0,sinf(a));g.X=f.d(d);g.Z=f.d(cross(d,V(0,1,0)));box(g,{.75f,.45f,.75f},m);}
void drum(Fr f,F r,F h,int sm,int hm,int n,F ph,bool two=true){shellm(f,r,h,sm);hoop(f,r,hm);Fr b=f;b.o=f.pt({0,-h,0});b.Y=-f.Y;b.Z=-f.Z;hoop(b,r,hm);
 M[HEADT].p=0;Mat hd=M[HEADT];hd.p=r;int H=addM(hd);lathe(f,{{r-.1f,.15f},{r-.5f,.45f},{r-1.1f,.12f},{0,.12f}},H,120);lathe(b,{{r-.1f,.15f},{r-.5f,.4f},{r-1.1f,.12f},{0,.12f}},BOTH,120);
 for(int i=0;i<n;i++){F a=ph+2*PI*i/n;if(two){F o=min(h*.27f,8.f);lug(f,r,-o,a,hm);lug(f,r,-h+o,a,hm);rodv(f,r,.9f,-o,a,hm);rodv(b,r,.9f,-o,a,hm);}else{lug(f,r,-h/2,a,hm,1.25f);rodv(f,r,.9f,-h/2,a,hm);rodv(b,r,.9f,-h/2,a,hm);}}}
Fr tilt(V o,F tx,F tz){Fr f;f.o=o;F c=cosf(tx),s=sinf(tx);f.Y={0,c,s};f.Z={0,-s,c};F a=cosf(tz),b=sinf(tz);V X=f.X*a+f.Y*b,Y=f.Y*a-f.X*b;f.X=X;f.Y=Y;return f;} // tx>0 inclina a face para o público
void foot(V p,V dir){cap(p-dir*2.2f+V(0,.6f,0),p+V(0,1.1f,0),1.25f,RUB,14);}
void tripod(V b,F y,F R,F ph,F tr=1.25f){ // pernas duplas com travessas
 for(int i=0;i<3;i++){F a=ph+2*PI*i/3;V d(cosf(a),0,sinf(a)),s(-d.z,0,d.x);V top=b+V(0,y,0)+d*2.2f,k=b+d*(R*.62f)+V(0,y*.42f,0),e=b+d*R+V(0,1.4f,0);
  for(int j=-1;j<=1;j+=2){V o=s*(j*.95f);cap(top+o,k+o,.42f,CH,10);cap(k+o,e+o*.5f,.42f,CH,10);cap(b+V(0,y*.36f,0)+d*1.6f+o*.8f,k+o,.36f,CH,10);}ball(k,.85f,CH);foot(e,d);}
 cyl(b+V(0,y-1.8f,0),b+V(0,y+1.8f,0),tr+1.1f,CH);cyl(b+V(0,y*.36f-1.3f,0),b+V(0,y*.36f+1.3f,0),tr+.8f,CH);cyl(b+V(0,3.2f,0),b+V(0,y+2,0),tr*.72f,CH);}
void collar(V p,F r,F a){cyl(p-V(0,1.7f,0),p+V(0,1.7f,0),r+.75f,CH);V d(cosf(a),0,sinf(a));cyl(p+d*r,p+d*(r+2.8f),.5f,CH);V s(-d.z,.0f,d.x);cap(p+d*(r+2.9f)-V(0,1.5f,0)-s*.4f,p+d*(r+2.9f)+V(0,1.5f,0)+s*.4f,.45f,CH,10);}
void wing(Fr f){lathe(f,{{0,0},{1.5f,0},{1.7f,.3f},{1.7f,1.0f},{1.5f,1.3f},{0,1.3f}},FELT,28);cyl(f.pt({0,1.2f,0}),f.pt({0,4.4f,0}),.33f,CH);cyl(f.pt({0,1.3f,0}),f.pt({0,2.6f,0}),.85f,CH);for(int s=-1;s<=1;s+=2)cap(f.pt({s*.8f,2.0f,0}),f.pt({s*2.0f,3.2f,0}),.42f,CH,12);}
vector<pair<F,F>>cymp(F r,int k){F br=r*(k==2?.2f:k==1?.24f:.21f),bh=r*(k==2?.13f:.1f),bw=r*.13f;vector<pair<F,F>>p;auto y=[&](F q){F yb=bw*(1-powf(q/r,1.6f));if(q<br){F t=q/br;yb+=bh*sqrtf(max(0.f,1-t*t*.98f))-.14f*bh;}else yb+=(-.0f)*bh;return yb;};int n=54;for(int i=0;i<=n;i++){F q=r*(1-(F)i/n);if(q<.6f)q=.6f;F Y;if(k==2&&q>r*.8f){F t=(q-r*.8f)/(r*.2f);Y=y(r*.8f)-r*.012f*sinf(PI*min(1.f,t*2))+t*t*r*.12f;}else Y=y(q);p.push_back({q,Y});}return p;}
void cymbal(Fr f,F r,int k,int mt){auto p=cymp(r,k);Mat m=M[mt];m.p+=hs(int(r*10),int(f.o.x),3);int o=obj(f),mm=addM(m);lathe(f,p,mm,200,o);auto q=p;reverse(q.begin(),q.end());for(auto&z:q)z.second-=.16f;lathe(f,q,mm,120,o);lathe(f,{{r,-.16f+p[0].second},{r+.03f,p[0].second-.08f},{r,p[0].second}},mm,200,o);
}
F topY(F r,int k){return cymp(r,k).back().second;}
void stand(string n,Fr c,F r,int k,V base,F ph,bool boom){part("s_"+n,base);F y=32,H=c.o.y;V t;tripod(base,y,29,ph);F top=topY(r,k)*0;(void)top;
 V cc=c.pt({0,-2.2f,0});
 if(boom){V arm=norm(V(base.x-c.o.x,-10,base.z-c.o.z));F D=hypotf(base.x-c.o.x,base.z-c.o.z);t=V(base.x,cc.y-max(9.f,D*.42f),base.z);
  cyl(base+V(0,y,0),V(base.x,y+(t.y-y)*.52f,base.z),1.28f,CH);collar(V(base.x,y+(t.y-y)*.52f,base.z),1.28f,ph+1);cyl(V(base.x,y+(t.y-y)*.5f,base.z),t,.98f,CH);collar(V(base.x,y+3,base.z),1.28f,ph+2.4f);
  V ax=norm(cross(arm,V(0,1,0)));cyl(t-ax*2.1f,t+ax*2.1f,1.7f,CH);cyl(t+ax*2,t+ax*4.6f,.45f,CH);cap(t+ax*4.6f-V(0,1.7f,0),t+ax*4.6f+V(0,1.7f,0),.5f,CH,10);
  V dir=norm(cc-c.d({0,3.5f,0})-t);V e=cc-c.d({0,3.5f,0});cyl(t-dir*20,e,.62f,CH);cap(t-dir*20,t-dir*24,.95f,RUB,14);ball(e,1.25f,CH);cyl(e-ax*1.4f,e+ax*1.4f,1.0f,CH);cyl(e,cc,.5f,CH);}
 else{t=V(base.x,cc.y-5,base.z);cyl(base+V(0,y,0),V(base.x,y+(t.y-y)*.55f,base.z),1.28f,CH);collar(V(base.x,y+(t.y-y)*.55f,base.z),1.28f,ph+1);cyl(V(base.x,y+(t.y-y)*.5f,base.z),t,.98f,CH);cyl(t-V(0,0,1.6f),t+V(0,0,1.6f),1.4f,CH);cyl(t,cc,.5f,CH);}
 lathe(along(cc,c.Y),{{0,0},{1.5f,0},{1.7f,.4f},{1.6f,1.6f},{0,1.6f}},FELT,28);
 part(n,V(c.o.x,H,c.o.z));cymbal(c,r,k,CYMT);Fr w=c;w.o=c.pt({0,topY(r,k)-.15f,0});wing(w);info(n,c,r);}
void hat(string n,V c,F r,F gap,F ph){Fr f=tilt(c,.03f,0);V b(c.x,0,c.z);part("s_"+n,b);tripod(b,30,25,ph);cyl(b+V(0,30,0),V(c.x,c.y-gap-4,c.z),1.25f,CH);collar(V(c.x,34,c.z),1.25f,ph+2);collar(V(c.x,52,c.z),1.1f,ph+1);cyl(V(c.x,c.y-gap-5,c.z),V(c.x,c.y-gap-2.6f,c.z),2.3f,BLK);
 Fr pd;pd.o=b+V(0,4.6f,15);F s=sinf(.2f),k=cosf(.2f);pd.Y={0,k,s};pd.Z={0,-s,k};box(pd,{4.2f,.5f,13},CHR2);for(int i=-3;i<=3;i++){Fr q=pd;q.o=pd.pt({0,.7f,i*3.2f});box(q,{3.2f,.22f,.6f},BLK);}
 part(n,c);Fr lo=f;lo.o=c-V(0,gap,0);lo.Y=-f.Y;lo.Z=-f.Z;cymbal(lo,r*.995f,1,CYMT);cymbal(f,r,1,CYMT);cyl(V(c.x,c.y-gap-3,c.z),V(c.x,c.y+topY(r,1)+15,c.z),.33f,CH);Fr w=f;w.o=f.pt({0,topY(r,1)-.1f,0});lathe(w,{{0,0},{1.4f,0},{1.5f,1.1f},{0,1.1f}},FELT,24);cyl(w.pt({0,1,0}),w.pt({0,4.6f,0}),.95f,CH);collar(w.pt({0,4,0}),.5f,.6f);info(n,f,r);}
void snare(V c,F r,F h){V b(c.x,0,c.z);part("s_snare",b);tripod(b,22,24,.5f,1.4f);cyl(b+V(0,22,0),V(c.x,c.y-h-8,c.z),1.3f,CH);collar(V(c.x,31,c.z),1.3f,1);for(int i=0;i<3;i++){F a=1.57f+2*PI*i/3;V d(cosf(a),0,sinf(a));V m=V(c.x,c.y-h-6,c.z),e=V(c.x,c.y-h-1.6f,c.z)+d*(r+.4f);cap(m,e,.6f,CH,12);cap(e,e+V(0,4,0),.6f,CH,12);cap(e-d*1.8f,e+V(0,.2f,0)+d*.3f,1.0f,RUB,12);}cyl(V(c.x,c.y-h-9,c.z),V(c.x,c.y-h-4.5f,c.z),2.1f,CH);
 part("snare",c);Fr f=tilt(c,.05f,0);drum(f,r,h,SNSH,HOOP,10,.314f,false);Fr g=f;F a=1.05f;V d(cosf(a),0,sinf(a));g.o=f.pt(d*(r+1.6f)+V(0,-h*.5f,0));g.X=f.d(d);g.Z=f.d(cross(d,V(0,1,0)));box(g,{.9f,2.9f,1.3f},CH);cap(g.pt({1.6f,-2.4f,0}),g.pt({1.6f,3.4f,0}),.5f,CH,12);info("snare",f,r,h);}
void tom(string n,V c,F r,F h,F tx,F tz,V post){part("s_"+n,V(post.x,post.y,c.z-r));V m(c.x+(c.x>post.x?-1:1)*(fabsf(c.x-post.x)<4?0:r*.55f),c.y-h*.5f,c.z-r-3.5f);V top(post.x,max(post.y+12,c.y-h*.55f),post.z);if(post.y>=0){cyl(post,top,1.35f,CH);collar(V(post.x,post.y+3,post.z),1.35f,-1.5f);ball(top,2.2f,CH);bez(top,V((top.x+m.x)/2,top.y+3,top.z),m,.75f,CH);if(post.y<2)tripod(post,26,24,1.2f);}
 part(n,c);Fr f=tilt(c,tx,tz);drum(f,r,h,SHELL,HOOP,r<14?6:8,PI/ (r<14?6:8));
 Fr g=f;g.o=f.pt({0,-h*.5f,r+.35f});lathe([&]{Fr q=g;q.Y=f.Z;q.Z=-f.Y;return q;}(),{{1.7f,-.3f},{1.7f,.12f},{1.4f,.3f},{0,.3f}},CH,32);info(n,f,r,h);}
void floort(V c,F r,F h){part("s_floor",V(c.x,0,c.z-r));for(int i=0;i<3;i++){F a=PI*(.5f+(i-1)*.62f)+ (i==1?PI:0);V d(cosf(a),0,sinf(a));V p=V(c.x,0,c.z)+d*(r+2.2f);cyl(V(p.x,c.y-h*.35f,p.z),V(p.x,9,p.z),.62f,CH);bez(V(p.x,9,p.z),V(p.x,5,p.z),p+d*3+V(0,2.2f,0),.62f,CH);foot(p+d*3.4f+V(0,.8f,0),V(0,-1,0)*.2f);Fr g;g.o=V(p.x,c.y-h*.62f,p.z)-d*.8f;g.X=d;g.Z=cross(d,V(0,1,0));box(g,{1.2f,2.2f,1.6f},CH);cyl(g.pt({1.2f,0,0}),g.pt({3.4f,0,0}),.5f,CH);}
 part("floor",c);Fr f=tilt(c,.03f,0);drum(f,r,h,SHELL,HOOP,8,PI/8);Fr g=f;g.o=f.pt({0,-h*.42f,r+.35f});lathe([&]{Fr q=g;q.Y=f.Z;q.Z=-f.Y;return q;}(),{{1.7f,-.3f},{1.7f,.12f},{1.4f,.3f},{0,.3f}},CH,32);info("floor",f,r,h);}
void kick(vector<V>cs,F r,F D){for(size_t i=0;i<cs.size();i++){V c=cs[i];if(i==0)part("kick",c);Fr f;f.o=c;f.Y={0,0,1};f.Z={0,-1,0};f.X={1,0,0};Fr b=f;b.o=c-V(0,0,D);
  shellm(f,r,D,SHELL);for(int e=0;e<2;e++){Fr h=e?b:f;F s=e?-1:1;lathe(h,s>0?vector<pair<F,F>>{{r+.3f,-3.6f},{r+1.7f,-3.6f},{r+1.9f,-3.3f},{r+1.9f,.5f},{r+1.6f,.8f},{r+.3f,.8f},{r+.1f,.4f},{r+.1f,-3.6f}}:vector<pair<F,F>>{{r+.3f,-1},{r+1.9f,-1},{r+1.9f,2.8f},{r+.3f,2.8f}},HOOPW,200);}
  Mat lm=M[LOGOH];lm.p=r;int H=addM(lm);F hr=r*.17f,hx=r*.44f,hz=r*.42f; // pele com furo de microfone
  lathe(f,{{r,.3f},{r-.5f,.55f},{r-1.2f,.2f}},H,160);int o=obj(f);{int N=220;for(int j=0;j<N;j++){F a0=2*PI*j/N,a1=2*PI*(j+1)/N;auto ed=[&](F a){V d(cosf(a),0,sinf(a));F B=hx*d.x+hz*d.z,Cq=hx*hx+hz*hz-(r-1.2f)*(r-1.2f);F t=-B+sqrtf(B*B-Cq);return V(hx+d.x*t,.2f,hz+d.z*t);};auto in=[&](F a){return V(hx+cosf(a)*hr,.2f,hz+sinf(a)*hr);};V n=f.Y;tri(f.pt(in(a0)),f.pt(ed(a0)),f.pt(ed(a1)),n,n,n,H,o);tri(f.pt(in(a0)),f.pt(ed(a1)),f.pt(in(a1)),n,n,n,H,o);}}
  Fr hf=f;hf.o=f.pt({hx,.25f,hz});torus(hf,hr,.4f,CH,64);lathe(b,{{0,.5f},{r-1,.5f}},INN,64);
  for(int k=0;k<10;k++){F a=2*PI*(k+.5f)/10;V d(cosf(a),0,sinf(a));Fr g=f;g.o=f.pt(d*(r+1.2f)+V(0,.3f,0));g.X=f.d(d);g.Z=f.d(cross(d,V(0,1,0)));box(g,{1.35f,.8f,1.5f},CH);Fr q=g;q.o=g.pt({1.25f,-2.2f,0});box(q,{.45f,2.9f,1.2f},CH);cyl(g.pt({2.1f,1.6f,0}),g.pt({2.1f,-D*.3f,0}),.34f,CH,-1,10);cyl(g.pt({2.1f,1.0f,0}),g.pt({2.1f,2.2f,0}),.62f,CH,-1,8);
   for(int e=0;e<2;e++){V p=d*(r+1.1f);F y=e?-D*.68f:-D*.32f;cap(f.pt(p+V(0,y-2.3f,0)),f.pt(p+V(0,y+2.3f,0)),.95f,CH,16);ball(f.pt(d*(r+1.8f)+V(0,y,0)),.55f,CH);}}
  for(int s=-1;s<=1;s+=2){V p=c+V(s*(r+.5f)*.93f,-r*.36f,-9),e=c+V(s*(r+13),-c.y+1.6f,9);cyl(p-V(s*1.5f,0,0),p+V(s*2.2f,0,0),2.6f,CH);cyl(p+V(s*1.4f,0,0),e,.95f,CH,.75f);cap(e,e+V(s*.4f,-.6f,.4f),1.5f,RUB,14);}
  if(i==0)info("kick",f,r);else{I.back().twin=true;I.back().c2=c;}}}
// ---- cenários
void room(string k){part("room",V(0,0,-900));P.back().room=true;int fl,wl;auto quad=[&](V a,V b,V c,V d,int m){V n=norm(cross(b-a,c-a));int o=obj(Fr());tri(a,b,c,n,n,n,m,o);tri(a,c,d,n,n,n,m,o);};F Z=-170;
 Mat f;f.tex=PLANK;f.coat=.8f;Mat w;
 auto curtain=[&](V c,F z,F amp){Mat m;m.c=c;m.tex=VELVET;m.coat=.35f;m.crough=.42f;int mm=addM(m),o=obj(Fr());auto zz=[&](F x,F y){F w=sinf(x*.21f+sinf(x*.037f)*2.4f)+.45f*sinf(x*.47f+1+sinf(x*.05f));return z+amp*w*(.75f+.25f*sinf(x*.02f))+2*sinf(y*.02f+x*.1f);};int N=1600;F x0=-620,x1=620;for(int i=0;i<N;i++)for(int j=0;j<6;j++){F a=x0+(x1-x0)*i/N,b=x0+(x1-x0)*(i+1)/N,y0=520.f*j/6,y1=520.f*(j+1)/6;auto p=[&](F x,F y){return V(x,y,zz(x,y));};auto n=[&](F x,F y){return norm(V(-(zz(x+.2f,y)-zz(x-.2f,y))/.4f,0,1));};tri(p(a,y0),p(b,y0),p(b,y1),n(a,y0),n(b,y0),n(b,y1),mm,o);tri(p(a,y0),p(b,y1),p(a,y1),n(a,y0),n(b,y1),n(a,y1),mm,o);}};
 if(k=="classico"){f.c={.10f,.032f,.014f};f.c2={.36f,.13f,.055f};w.tex=STONE;w.c={.10f,.050f,.028f};w.c2={.30f,.17f,.095f};w.p=118;}
 else if(k=="rock"){f.c={.05f,.034f,.026f};f.c2={.19f,.13f,.095f};}
 else if(k=="jazz"){f.c={.09f,.035f,.013f};f.c2={.30f,.13f,.05f};}
 else if(k=="eletronico"){f.tex=CONC;f.coat=.7f;f.c={.12f,.125f,.13f};f.c2={.34f,.33f,.32f};w.tex=WIN;w.emit=V(.20f,.72f,1.0f)*.8f;}
 else{f.tex=CONC;f.coat=.8f;f.c={.025f,.02f,.02f};f.c2={.10f,.08f,.07f};w.tex=CONC;w.c={.02f,.006f,.006f};w.c2={.10f,.018f,.014f};}
 fl=addM(f);quad({-900,0,Z-60},{-900,0,900},{900,0,900},{900,0,Z-60},fl);
 if(k=="rock")curtain({.012f,.045f,.20f},Z,9);else if(k=="jazz")curtain({.26f,.012f,.016f},Z,9);else{wl=addM(w);quad({-900,0,Z},{900,0,Z},{900,700,Z},{-900,700,Z},wl);}
 if(k=="classico"){Mat t;t.c={.07f,.028f,.014f};t.coat=.5f;t.crough=.15f;int tm=addM(t);Fr b;b.o={0,121,Z+3};box(b,{900,4,6},tm);Mat g;g.c={.012f,.012f,.016f};g.coat=1;int gm=addM(g);for(int i=-2;i<=2;i++){Fr q;q.o={i*250.f+60,230,Z+1};box(q,{108,96,1},gm);q.o={i*250.f-62,230,Z+3};box(q,{7,110,4},tm);}Mat e;e.emit=V(1.0f,.42f,.13f)*.75f;int em=addM(e);for(int i=0;i<3;i++){Fr q;q.o={-215.f+i*215,232,Z+2.2f};box(q,{i==1?52.f:34.f,44,.3f},em);}}
 if(k=="eletronico"){Mat r;r.c={.12f,.13f,.14f};r.coat=.4f;r.crough=.3f;int rm=addM(r);for(int i=0;i<60;i++)cap(V(-420+i*14.2f,8,Z+9),V(-420+i*14.2f,72,Z+9),3.6f,rm,14);for(int i=-1;i<=1;i+=2){cyl(V(i*186.f-93,0,Z+14),V(i*186.f-93,500,Z+14),4,rm);cyl(V(i*186.f-80,0,Z+12),V(i*186.f-80,500,Z+12),2.2f,rm);}}
 if(k=="jazz"){Mat e;e.emit=V(1.0f,.55f,.2f)*9;int em=addM(e);Mat wq;wq.c=.02f;int wm=addM(wq);for(int s=0;s<2;s++){V pv;for(int i=0;i<=26;i++){F x=-330+i*25.4f,t=fmodf(i/13.f+s*.5f,1);V p(x,168+s*34+70*(t-.5f)*(t-.5f)*4*.5f,Z+22+s*8);if(i)cap(pv,p,.35f,wm,6);pv=p;ball(p-V(0,3.5f,0),2.3f,em);}}}
}
void lights(string k){V hi=k=="rock"?V(.72f,.86f,1):k=="eletronico"?V(.75f,.95f,1):V(1,.86f,.68f);light({-75,350,-150},{0,90,40},80,120,hi*11);light({95,350,-150},{40,90,40},60,120,hi*11);light({-215,320,-120},{-60,90,20},45,130,hi*9);light({215,330,-120},{60,90,20},45,130,hi*8);light({-330,150,330},{0,60,0},50,230,hi*4.5f);light({330,150,330},{0,60,0},50,230,hi*4.5f);V w(1,.93f,.83f);if(k=="classico"){light({-190,330,250},{-20,60,0},110,80,w*11);light({230,300,150},{40,60,0},60,150,V(1,.85f,.68f)*8);light({0,370,-40},{0,60,0},260,60,V(1,.93f,.85f)*8);light({-260,190,-110},{-60,80,0},30,120,V(1,.55f,.25f)*15);light({270,190,-120},{60,80,0},30,120,V(1,.62f,.32f)*13);light({-120,60,-120},{-120,60,-170},120,40,V(1,.5f,.2f)*2.2f);envA={.02f,.013f,.009f};envB={.07f,.05f,.036f};}
 else if(k=="rock"){light({-170,340,240},{-20,60,0},130,100,V(.86f,.93f,1)*10);light({220,320,180},{40,60,0},60,140,V(.8f,.9f,1)*8);light({0,380,-50},{0,60,0},280,60,V(.75f,.87f,1)*10);light({-280,200,-110},{-60,80,0},36,130,V(.25f,.5f,1)*20);light({280,200,-110},{60,80,0},36,130,V(.25f,.5f,1)*20);light({0,430,-90},{0,60,-175},420,30,V(.3f,.5f,1)*13);envA={.008f,.012f,.025f};envB={.03f,.045f,.085f};}
 else if(k=="jazz"){light({-180,330,240},{-20,60,0},130,110,V(1,.78f,.5f)*10);light({230,300,170},{40,60,0},60,140,V(1,.7f,.42f)*8);light({0,370,-40},{0,60,0},260,60,V(1,.8f,.55f)*8);light({-280,170,-110},{-60,80,0},36,120,V(1,.35f,.2f)*14);light({280,170,-110},{60,80,0},36,120,V(1,.45f,.2f)*14);light({0,400,-80},{0,120,-175},300,30,V(1,.5f,.25f)*9);envA={.02f,.01f,.007f};envB={.06f,.036f,.024f};}
 else if(k=="eletronico"){light({-190,330,250},{-20,60,0},150,110,V(1,.9f,.78f)*8);light({230,300,170},{40,60,0},60,150,V(1,.86f,.7f)*7);light({0,370,-40},{0,60,0},260,60,V(.8f,.95f,1)*9);light({-130,230,-150},{-40,40,40},170,200,V(.3f,.85f,1)*4);light({150,230,-150},{60,40,40},170,200,V(.3f,.85f,1)*4);envA={.014f,.02f,.024f};envB={.05f,.07f,.08f};}
 else{light({-150,340,240},{-20,60,0},110,90,V(1,.92f,.84f)*10);light({210,320,200},{40,60,0},50,140,V(1,.9f,.8f)*8);light({0,380,-40},{0,60,0},280,50,V(1,.9f,.8f)*10);light({-250,70,-90},{-60,60,20},60,110,V(1,.16f,.035f)*11);light({250,70,-90},{60,60,20},60,110,V(1,.16f,.035f)*11);light({0,45,-140},{0,60,0},260,40,V(1,.17f,.03f)*3);light({-230,30,110},{-60,60,0},40,40,V(1,.18f,.04f)*7);light({230,30,110},{60,60,0},40,40,V(1,.18f,.04f)*7);envA={.03f,.010f,.003f};envB={.03f,.018f,.012f};}}
void mats(string k){auto mt=[&](V c,F r){Mat m;m.c=c;m.metal=1;m.rough=r;return addM(m);};auto pl=[&](V c,F co,F cr){Mat m;m.c=c;m.coat=co;m.crough=cr;return addM(m);};CH=mt({.82f,.84f,.86f},.13f);CHR2=mt({.62f,.63f,.65f},.35f);BLK=pl({.02f,.02f,.022f},.7f,.2f);RUB=pl({.018f,.018f,.019f},.35f,.35f);FELT=pl({.10f,.09f,.085f},0,0);INN=pl({.22f,.13f,.07f},.2f,.3f);
 Mat s,h,c,l,sn;h.tex=COAT;h.coat=.25f;h.crough=.35f;h.c={.80f,.78f,.73f};c.tex=CYM;c.metal=1;s.coat=1;l.tex=LOGO;l.coat=.45f;l.crough=.22f;HOOP=CH;Mat b;b.c={.30f,.29f,.28f};b.coat=.9f;b.crough=.06f;SNSH=mt({.78f,.79f,.81f},.2f);
 if(k=="classico"){s.tex=SPARK;s.c={.36f,.008f,.012f};s.c2={1,.12f,.10f};HOOPW=addM([&]{Mat m=s;return m;}());c.c={.50f,.29f,.11f};c.c2={.98f,.74f,.42f};c.rough=.16f;c.coat=.5f;c.p=0;l.c={.82f,.76f,.63f};l.c2={.20f,.012f,.014f};}
 else if(k=="rock"){s.tex=SPARK;s.c={.006f,.03f,.22f};s.c2={.12f,.42f,1};HOOPW=addM(s);c.c={.36f,.22f,.10f};c.c2={.86f,.62f,.34f};c.rough=.26f;c.coat=1.3f;c.p=2;l.c={.010f,.013f,.025f};l.c2={.62f,.68f,.78f};l.coat=.9f;l.crough=.08f;}
 else if(k=="jazz"){s.tex=WOOD;s.c={.62f,.24f,.055f};s.c2={.20f,.055f,.012f};s.p=4;HOOPW=addM(s);c.c={.50f,.30f,.12f};c.c2={.95f,.70f,.36f};c.rough=.24f;c.coat=.9f;c.p=3;l.c={.80f,.73f,.58f};l.c2={.13f,.045f,.015f};SNSH=mt({.80f,.55f,.24f},.22f);}
 else if(k=="eletronico"){s.c={.60f,.62f,.64f};s.tex=T0;s.crough=.05f;HOOPW=pl({.03f,.032f,.035f},.8f,.12f);h.tex=MESH;h.c={.66f,.68f,.69f};h.coat=.15f;c.tex=T0;c.metal=0;c.c={.028f,.030f,.034f};c.coat=.55f;c.crough=.30f;l.tex=LOGO;l.c={.70f,.72f,.73f};l.c2={.02f,.10f,.12f};HOOP=pl({.022f,.023f,.026f},.6f,.25f);SNSH=addM(s);}
 else{s.c={.010f,.010f,.011f};s.crough=.018f;HOOPW=pl({.012f,.012f,.013f},1,.02f);c.c={.40f,.27f,.12f};c.c2={.92f,.70f,.40f};c.rough=.2f;c.coat=1.0f;c.p=2;h.tex=CLEARH;h.c={.10f,.10f,.105f};h.coat=1;l.c={.62f,.60f,.57f};l.c2={.008f,.008f,.008f};l.coat=.7f;l.crough=.1f;SNSH=mt({.07f,.07f,.075f},.16f);}
 SHELL=addM(s);HEADT=addM(h);CYMT=addM(c);LOGOH=addM(l);BOTH=addM(b);}
void build(string k){bool m=k=="metal";F q=.23f; // inclinação dos pratos para o público
 auto C=[&](string n,V p,F r,int kd,F tx,F tz,V b,F ph,bool bm=true){Fr f=tilt(p,tx,tz);stand(n,f,r,kd,b,ph,bm);};
 if(!port){
  if(m)kick({{-31,29.5f,36},{33,29.5f,36}},27.5f,42);else kick({{0,k=="jazz"?27.f:30.f,36}},k=="jazz"?25:28,k=="jazz"?36:42);
  F e=m?20:0;F ky=m?-1:k=="jazz"?52:59;
  tom("tom1",{-36,m?84.f:83.f,6},14,20,-.10f,.08f,m?V(-9,56,-4):V(-9,ky,2));tom("tom2",{0,m?87.f:86.f,0},16,22,-.10f,0,m?V(0,54,-8):V(0,ky,-6));tom("tom3",{38,m?85.f:84.f,0},18.2f,25,-.10f,-.08f,m?V(11,56,-4):V(9,ky,2));
  snare({-54-e*1.2f,60,36},18.5f,15);floort({72+e,55,32},21.5f,39);hat("hhc",{-89-e*1.1f,85,26},19,1.1f,.4f);hat("hho",{-122-e*.8f,103,-6},19,5.2f,1.1f);
  C("crash1",{-76-e*.7f,132,-24},25.5f,0,q,.13f,{-106-e*.5f,0,-46},.2f);C("splash",{-20,118,-28},14.5f,0,q,.05f,{-46,0,-54},1);C("crash2",{45+e*.5f,133,-28},26.5f,0,q,-.10f,{74+e*.5f,0,-52},.9f);C("china",{106+e,128,-22},26,2,q+.06f,-.16f,{128+e*.6f,0,-48},.5f);C("ride",{110+e*.8f,92,12},29,0,q-.02f,-.10f,{131+e*.6f,0,-14},1.3f);
 }else{F e=m?6:0;
  if(m)kick({{-28,29.5f,36},{30,29.5f,36}},27.5f,42);else kick({{0,k=="jazz"?27.f:30.f,36}},k=="jazz"?25:28,k=="jazz"?36:42);F ky=m?-1:k=="jazz"?52:59;
  tom("tom1",{-31,91,2},12.8f,19,-.06f,.07f,m?V(-9,56,-4):V(-9,ky,2));tom("tom2",{0,95,-4},15,21,-.06f,0,m?V(0,54,-8):V(0,ky,-6));tom("tom3",{34,91,1},16.8f,23,-.06f,-.07f,m?V(11,56,-4):V(9,ky,2));
  snare({-57-e,60,46},18,15);floort({59+e,58,44},21,38);hat("hhc",{-83,90,16},18.5f,1.1f,.4f);hat("hho",{-84,125,-22},18.5f,5.2f,1.1f);
  C("crash1",{-54,166,-34},24,0,q,.10f,{-80,0,-52},.2f);C("splash",{0,146,-30},13.5f,0,q,0,{-24,0,-56},1);C("crash2",{54,168,-36},25,0,q,-.10f,{78,0,-54},.9f);C("china",{80,132,-24},24,2,q+.04f,-.12f,{92,0,-50},.5f);C("ride",{76,99,8},27,0,q-.02f,-.08f,{96,0,-20},1.3f);}
}
void extras(){auto pl=[&](V c,F co,F cr){Mat m;m.c=c;m.coat=co;m.crough=cr;return addM(m);};Mat wd;wd.tex=WOOD;wd.c={.55f,.22f,.06f};wd.c2={.2f,.06f,.014f};wd.coat=1;wd.p=9;int W=addM(wd);auto st=[&](V b,F y){tripod(b,26,24,.5f);cyl(b+V(0,26,0),b+V(0,y,0),1.1f,CH);collar(b+V(0,44,0),1.1f,1);};
 F X=-150;{V c(X,75,0);part("s_conga",V(X,0,-20));part("conga",c);Fr f=tilt(c,.05f,0);vector<pair<F,F>>p;for(int i=0;i<=30;i++){F t=i/30.f;p.push_back({14+4.2f*sinf(t*2.6f)-t*3.5f,-t*70});}lathe(f,p,W,140);torus([&]{Fr g=f;g.o=f.pt({0,-.6f,0});return g;}(),14.6f,.75f,CH);Mat h=M[HEADT];h.tex=COAT;h.p=14;h.c={.74f,.62f,.44f};lathe(f,{{14.4f,-.4f},{13.6f,.5f},{0,.5f}},addM(h),120);for(int i=0;i<6;i++){F a=PI*(i+.5f)/3;V d(cosf(a),0,sinf(a));cyl(f.pt(d*15.8f+V(0,-.5f,0)),f.pt(d*17.6f+V(0,-15,0)),.5f,CH);Fr g=f;g.o=f.pt(d*17.6f+V(0,-15,0));g.X=f.d(d);g.Z=f.d(cross(d,V(0,1,0)));box(g,{.7f,2.4f,1.8f},CH);}torus([&]{Fr g=f;g.o=f.pt({0,-52,0});return g;}(),15.6f,.35f,CH);info("conga",f,14,20);}
 X=-90;{V c(X,80,0);part("s_bell",V(X,0,-9));st({X,0,-6},72);part("bell",c);int m=pl({.02f,.02f,.022f},.9f,.08f);Fr f=tilt(c,.5f,.12f);int o=obj(f);V a[2][4];for(int j=0;j<2;j++){F w=j?6.6f:4.2f,h=j?4.2f:2.8f,z=j?9:-9;a[j][0]=f.pt({-w,-h,z});a[j][1]=f.pt({w,-h,z});a[j][2]=f.pt({w,h,z});a[j][3]=f.pt({-w,h,z});}for(int i=0;i<4;i++){int n=(i+1)%4;V N=norm(cross(a[0][n]-a[0][i],a[1][i]-a[0][i]));tri(a[0][i],a[0][n],a[1][n],N,N,N,m,o);tri(a[0][i],a[1][n],a[1][i],N,N,N,m,o);}V N=f.d({0,0,-1});tri(a[0][0],a[0][1],a[0][2],N,N,N,m,o);tri(a[0][0],a[0][2],a[0][3],N,N,N,m,o);for(int i=0;i<4;i++)cap(a[1][i],a[1][(i+1)%4],.35f,CH,10);cyl(f.pt({0,-3,-8}),c+V(0,-9,-6),1.1f,CH);info("bell",f,8);}
 X=-30;{V c(X,80,0);part("s_block",V(X,0,-9));st({X,0,-6},74);part("block",c);Fr f=tilt(c,.45f,.1f);box(f,{10,3.2f,4.2f},W);Fr g=f;g.o=f.pt({0,.6f,4.0f});box(g,{7.5f,.9f,.4f},BLK);g=f;for(int s=-1;s<=1;s+=2){g.o=f.pt({s*9.5f,0,0});box(g,{.9f,3.4f,4.4f},BLK);}cyl(f.pt({0,-3,0}),c+V(0,-7,-6),1,CH);info("block",f,10);}
 X=30;{V c(X,82,0);part("s_ring",V(X,0,-9));st({X,0,-6},72);part("ring",c);Fr f=tilt(c,.95f,.1f);int m=pl({.42f,.02f,.018f},1,.05f);for(int s=-1;s<=1;s+=2){Fr g=f;g.o=f.pt({0,s*1.5f,0});torus(g,10.5f,.85f,m);}for(int i=0;i<10;i++){F a=2*PI*i/10;Fr g=f;g.o=f.pt({cosf(a)*10.5f,0,sinf(a)*10.5f});for(int s=-1;s<=1;s+=2)lathe(g,{{2.3f,s*.22f},{1.2f,s*.22f+.12f},{0,s*.22f+.28f}},CH,24);}info("ring",f,11);}
 X=90;{V c(X,84,0);part("s_tri",V(X,0,-9));st({X,0,-6},96);part("tri",c);V a(X-9,c.y-7,0),b(X+9,c.y-7,0),t(X,c.y+8.5f,0);cap(t,a,.6f,CH);cap(a,b,.6f,CH);cap(b,t+V(1.6f,-2.6f,0),.6f,CH);cyl(t+V(0,.3f,0),t+V(0,3.5f,-6),.12f,FELT);Fr f=tilt(c,1.3f,0);info("tri",f,10);}
 X=150;{V c(X,80,0);part("s_pad",V(X,0,-9));st({X,0,-6},76);part("pad",c);Fr f=tilt(c,.42f,0);lathe(f,{{9.8f,-2.6f},{10,-2.2f},{10,-.6f},{9.6f,0},{9.2f,.1f},{0,.1f}},RUB,120);torus([&]{Fr g=f;g.o=f.pt({0,-1.4f,0});return g;}(),10.1f,.35f,CH);cyl(f.pt({0,-2,0}),c+V(0,-6,-5),1,CH);info("pad",f,10);}
}
int main(int ac,char**av){kitn=av[1];port=!strcmp(av[2],"port");string out=av[3];int spp=atoi(av[4]);F sc=atof(av[5]);string flt=ac>6?av[6]:"";
 {FILE*f=fopen((out+"/logo_"+kitn+".raw").c_str(),"rb");if(f){logo.resize(LN*LN);if(fread(logo.data(),1,LN*LN,f)!=size_t(LN*LN))logo.clear();fclose(f);}}
 P.reserve(80);bool ex=kitn=="extras";mats(ex?"classico":kitn);if(ex)extras();else{ROOM0=M.size();room(kitn);ROOM1=M.size();build(kitn);}lights(ex?"classico":kitn);if(ex){envA={.02f,.018f,.016f};envB={.08f,.075f,.07f};}
 vector<Tri>A;for(auto&p:P)A.insert(A.end(),p.t.begin(),p.t.end());fprintf(stderr,"%s %s: %zu triangulos, %zu partes\n",kitn.c_str(),av[2],A.size(),P.size());all.build(A);
 F W=port?900:1600,H=port?1180:900;V eye=port?V(0,262,520):V(0,212,560),at=port?V(0,82,0):V(0,64,0);F foc=port?4.05f*520*.98f:4.62f*560*.98f;if(port)foc=2120;else foc=kitn=="metal"?2720:3020;
 V z=norm(eye-at),x=norm(cross(V(0,1,0),z)),y=cross(z,x);auto pj=[&](V p){V d=p-eye;F D=-dot(d,z);return V(W/2+foc*dot(d,x)/D,H/2-foc*dot(d,y)/D,D);};
 FILE*js=fopen((out+"/"+kitn+"_"+av[2]+".json").c_str(),"w");fprintf(js,"{\"w\":%g,\"h\":%g,\"scale\":%g,\"pieces\":{",W,H,sc);for(size_t i=0;i<I.size();i++){Info&q=I[i];V c=pj(q.c),a=pj(q.c+q.a),b=pj(q.c+q.b),a2=pj(q.c-q.a),b2=pj(q.c-q.b),lo=pj(q.c-V(0,q.h,0));fprintf(js,"%s\"%s\":{\"x\":%.1f,\"y\":%.1f,\"a\":[%.1f,%.1f],\"b\":[%.1f,%.1f],\"h\":%.1f",i?",":"",q.name.c_str(),(a.x+a2.x)/2,(b.y+b2.y)/2,(a.x-a2.x)/2,(a.y-a2.y)/2,(b.x-b2.x)/2,(b.y-b2.y)/2,q.h?lo.y-c.y:0);if(q.twin){V t=pj(q.c2);fprintf(js,",\"tx\":%.1f",t.x-c.x);}fprintf(js,"}");}fprintf(js,"},\"parts\":[");
 bool first=true;int nt=max(1u,thread::hardware_concurrency());
 for(auto&p:P){F x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;F s=sc;V sp=pj(p.sort);if(p.t.empty())continue;if(p.room){x0=W/2-1300;x1=W/2+1300;y0=port?-360:-300;y1=port?H+160:H+260;if(port){x0=W/2-900;x1=W/2+900;}s=.85f*min(1.f,sc);}else{for(auto&t:p.t)for(V v:{t.a,t.a+t.e1,t.a+t.e2}){V q=pj(v);x0=min(x0,q.x);x1=max(x1,q.x);y0=min(y0,q.y);y1=max(y1,q.y);}x0=floorf(x0-2);y0=floorf(y0-2);x1=ceilf(x1+2);y1=ceilf(y1+2);}
  int w=(x1-x0)*s,h=(y1-y0)*s;fprintf(js,"%s\n{\"n\":\"%s\",\"x\":%g,\"y\":%g,\"w\":%d,\"h\":%d,\"s\":%g,\"z\":%.1f}",first?"":",",p.name.c_str(),x0,y0,w,h,s,sp.z);first=false;if(!flt.empty()&&(","+flt+",").find(","+p.name+",")==string::npos)continue;
  Bvh pr;pr.build(p.t);vector<F>im(w*h*4);vector<V>AL(w*h),NO(w*h);vector<F>VA(w*h);atomic<int>row{0};vector<thread>th;int N=p.room?spp*3/2:spp;for(int k=0;k<nt;k++)th.emplace_back([&]{int j;while((j=row++)<h)for(int i=0;i<w;i++){Rng R{(uint64_t)(j*7919+i)*2654435761ull+88172645463325252ull};for(int q=0;q<8;q++)R();V c(0),ca(0),cn(0);F al=0,m2=0;int n=N;for(int q=0;q<n;q++){int g=sqrtf(n);F ox=(q%g+R())/g,oy=(q/g%g+R())/g;F sx=x0+(i+ox)/s-W/2,sy=H/2-(y0+(j+oy)/s);V d=x*sx+y*sy-z*foc,o=eye;if(p.room){F ft=len(eye-V(0,40,30))/foc;V fp=eye+d*ft;F r=5.5f*sqrtf(R()),a=2*PI*R();o=eye+x*(r*cosf(a))+y*(r*sinf(a));d=fp-o;}F a;V aa(0),an(0);V L=trace(o,norm(d),R,&pr,&a,&aa,&an);c+=L*a;ca+=aa*a;cn+=an*a;al+=a;{F l=(L.x+L.y+L.z)/3*a;m2+=l*l;}if(q==n/3&&al==0)break;if(q==n/3)n=N;}F*o=&im[(j*w+i)*4];if(al>0){o[0]=c.x/n;o[1]=c.y/n;o[2]=c.z/n;o[3]=al/n;int z0=j*w+i;AL[z0]=ca*(1/al);NO[z0]=cn*(1/al);F mu=(c.x+c.y+c.z)/3/al;VA[z0]=max(0.f,m2/al-mu*mu)/al;}}});for(auto&t:th)t.join();
  {vector<F>q=im;atomic<int>rw{0};vector<thread>tt;auto col=[&](int k){F a=im[k*4+3];return V(im[k*4],im[k*4+1],im[k*4+2])*(1/a);};int RA=p.room?5:4;for(int k=0;k<nt;k++)tt.emplace_back([&]{int j;while((j=rw++)<h)for(int i=0;i<w;i++){int c=j*w+i;if(im[c*4+3]<=0)continue;V A0=AL[c]+V(.04f),S(0);F W=0;for(int b=-RA;b<=RA;b++)for(int a=-RA;a<=RA;a++){int x=i+a,y=j+b;if(x<0||y<0||x>=w||y>=h)continue;int t=y*w+x;if(im[t*4+3]<=.02f)continue;V dn=NO[t]-NO[c],da=AL[t]-AL[c];F e=dot(dn,dn)/.012f+dot(da,da)/(.0015f+.03f*dot(A0,A0));if(e>9)continue;F dc=0,vv=0;int np=0;for(int v=-1;v<=1;v++)for(int u=-1;u<=1;u++){int x1=i+u,y1=j+v,x2=x+u,y2=y+v;if(min(x1,x2)<0||min(y1,y2)<0||max(x1,x2)>=w||max(y1,y2)>=h)continue;int p1=y1*w+x1,p2=y2*w+x2;if(im[p1*4+3]<=0||im[p2*4+3]<=0)continue;V D=col(p1)-col(p2);F l=(D.x+D.y+D.z)/3;dc+=l*l;vv+=VA[p1]+VA[p2];np++;}
     e+=max(0.f,dc/max(np,1)-vv/max(np,1))/(.5f*vv/max(np,1)+2e-5f);if(e>9)continue;F g=expf(-e)*im[t*4+3];V k2=col(t);V AT=AL[t]+V(.04f);S+=V(k2.x/AT.x,k2.y/AT.y,k2.z/AT.z)*g;W+=g;}if(W>0){V o=S*(1/W)*A0;F a=im[c*4+3];q[c*4]=o.x*a;q[c*4+1]=o.y*a;q[c*4+2]=o.z*a;}}});for(auto&t:tt)t.join();im.swap(q);}
  FILE*f=fopen((out+"/"+kitn+"_"+av[2]+"_"+p.name+".f32").c_str(),"wb");fwrite(im.data(),4,im.size(),f);fclose(f);}
 fprintf(js,"]}");fclose(js);}
