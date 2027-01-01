# Bateria Virtual

Simulador de bateria para navegador, em HTML, CSS e JavaScript puros, com amostras reais e Web Audio API. Sem servidor, conta ou serviço externo.

## Como abrir
- **Baixado do GitHub:** em *Code > Download ZIP*, extraia a pasta e abra `index.html` com dois cliques. Funciona sem internet.
- **Arquivo único:** `dist/bateria-virtual.html` reúne tudo em um arquivo só. Ele não fica no repositório; para gerar, rode `node tools/build_single.mjs`.
- **Versão modular:** abra `index.html` (também funciona direto do disco).
- **Hospedado em http(s):** na primeira visita o service worker guarda tudo; depois funciona offline e pode ser instalado.

Use Chrome ou Edge e fones/caixas com fio. Bluetooth costuma somar 100 a 300 ms de atraso, que nenhum programa consegue remover.

## Teclas padrão
| Fileira do Q: pratos | Fileira do A: tons e surdo | Fileira do Z: chimbal, bumbo, caixa |
|---|---|---|
| Q, U: Crash 1 | A, S: Tom 1 | Z: Chimbal aberto |
| W, I: Splash | D, F: Tom 2 | X: Chimbal fechado |
| E, O: Crash 2 | G, H: Tom 3 | C, N, M: Bumbo |
| R, P: China | J, K, L: Surdo | V, B: Caixa |
| T: Condução | | . (ponto): Aro |
| Y: Cúpula da condução | | tecla à direita do ponto: Chimbal no pé |

Peças adicionadas ao palco recebem os números, a partir do 1.

**Espaço** abafa os pratos (choke): corta o som de todos os pratos e do chimbal aberto que você acabou de tocar. No toque, use o botão *Abafar pratos*. A tecla pode ser trocada em Ajustes, e o abafar também entra na gravação e no WAV.

**Crescendo (swell)**: segure **Enter** para o rulo no crash, ou **Backspace** na condução. Começa quase inaudível e ganha força e velocidade, sem ritmo marcado; solte para deixar soar ou use Espaço para cortar. No toque, segure *Crescer crash* ou *Crescer condução*. As teclas e o tempo até o máximo (4 s) ficam em Ajustes. Entra na gravação e no WAV.

**Volume da bateria**: botão giratório *Bateria*, no palco e no Mixer, ou o controle na aba Músicas. Vai até +12 dB e não altera a música nem o metrônomo. O *Volume* do topo continua valendo para bateria e música juntas.

**Shift** segurado toca forte, **vírgula** segurada toca leve, **Esc** para tudo. O resto do tempo vale o seletor Leve/Médio/Forte.
No mouse, o ponto do clique muda a força; o botão direito toca leve.

## Tocar junto com suas músicas
Aba **Músicas**. Há dois caminhos, e os dois mantêm tudo no aparelho:
- **Conectar pasta** (Chrome e Edge no computador): escolha a pasta uma vez. Os MP3 dela, inclusive em subpastas, aparecem na lista, e os novos entram quando você volta à janela. Ao reabrir, o navegador pode pedir um clique em *Liberar acesso*.
- **Adicionar músicas** (qualquer navegador, também arrastando para a janela): guarda uma cópia no navegador. Some se os dados do site forem apagados.

Dá para mudar a velocidade (50% a 120%) sem mudar o tom, repetir um trecho, contar um compasso antes e usar *Gravar junto*. A gravação guarda só a referência à música; para ouvir ou exportar as duas, ela precisa estar acessível. Publicar o WAV com música de terceiros depende da autorização de quem detém os direitos.

## Estrutura
```
index.html, css/style.css
js/core.js        eventos, utilitários, armazenamento
js/config.js      kits, peças, posições e teclas padrão
js/engine.js      áudio: carga, camadas de intensidade, vozes, mixer, renderização
js/scenes.js      geometria das peças e recortes das imagens (gerado, não editar)
js/art.js         carga das imagens e recorte das peças
js/stage.js       mouse/toque, animações, reposicionamento
js/metronome.js   relógio de agendamento e metrônomo
js/rhythms.js     ritmos (texto simples, fácil de editar)
js/practice.js    modo de aprendizagem e avaliação
js/music.js       músicas: pasta, arquivos guardados, velocidade, repetição
js/musicui.js     aba Músicas e tocador compacto
js/credits.js     tela Licenças e créditos (texto em js/licencas.js, gerado de LICENCAS.md)
js/recorder.js    gravação, reprodução e WAV
js/swell.js       crescendo no prato
js/midi.js        bateria eletrônica/controlador MIDI
js/ui.js          botões giratórios e disposição dos painéis de vidro
js/panels.js      painéis (praticar, mixer, peças, gravador, ajustes)
js/main.js        integração, teclado, barra inferior
samples/*.js      um pacote de amostras por kit
img/*.webp        cenário e peças de cada kit, deitado (land) e em pé (port)
sw.js, manifest.webmanifest   uso offline quando hospedado
tools/            geração das amostras, das imagens (tools/render) e do arquivo único
tests/            unit.mjs (dados), e2e.js (navegador real, mede áudio), music.js (músicas) e web.js (offline e toque)
```

### Manutenção
- **Novo ritmo:** acrescente uma entrada em `js/rhythms.js` (`X` acento, `x` normal, `o` fantasma, `-` pausa) e rode `node tests/unit.mjs`.
- **Novo kit:** descreva-o em `kits()` de `tools/build_samples.py`, gere o pacote e registre-o em `BV.KITS` (`js/config.js`), `BV.CREDITS` (`js/main.js`), `sw.js` e `LICENCAS.md`.
- **Visual dos kits:** as imagens são modelos 3D próprios, renderizados por `tools/render/kit.cpp` (C++ puro, sem bibliotecas). Cores e materiais ficam em `mats()`, posições em `build()`, cenários em `room()` e luzes em `lights()`. Para refazer tudo: `bash tools/render/render.sh` (cerca de 20 min em 4 núcleos; precisa de g++, Python com numpy e Pillow, Node com Playwright). As posições de clique saem junto, em `js/scenes.js`.
- **Depois de alterar qualquer arquivo:** rode `node tools/build_single.mjs` e, se estiver hospedado, troque a versão `V` em `sw.js`.
- **Testes:** `node tests/unit.mjs`, `node tests/e2e.js [url] [filtro]`, `node tests/music.js` e `node tests/web.js`. Os três últimos precisam do Playwright.

## Limitações conhecidas
- Teclado comum não mede força: a intensidade vem do seletor e das teclas Shift e vírgula. Força real, só com caneta ou MIDI.
- Muitos teclados registram poucas teclas ao mesmo tempo (limite do hardware). Se uma combinação falhar, mude uma das teclas.
- Para repetir a mesma tecla, ela precisa subir por completo entre um toque e outro; senão o teclado não envia o segundo. Em viradas rápidas, alterne as teclas repetidas (V e B, C, N e M, J, K e L). No Windows, deixe as *Teclas de filtragem* desligadas: elas ignoram toques rápidos.
- O kit eletrônico tem uma gravação por peça; a força muda volume e brilho, não a amostra.
- **Logo nos pratos:** `img/logo-prato.webp`, aplicado por `logo()` em `js/stage.js`. Marca de terceiros: veja LICENCAS.md.
- **Trocar o som de uma peça:** `tools/patch_piece.py` recorta as batidas de um áudio e substitui só aquela peça.
- Peças que a biblioteca original não tem vêm de outra: splash dos kits rock e metal, china do clássico, aro e chimbal no pé do metal, splash e china do jazz. No jazz, tom 1, 2 e 3 são os dois tambores do kit em outras afinações.
- As amostras são MP3 VBR de alta qualidade, não PCM sem perda, para o conjunto caber em cerca de 30 MB.
- Algumas peças do catálogo não existem em todos os kits e usam uma parecida; o painel avisa, por exemplo "Crash 3 (usa Crash 2)". No eletrônico, Crash 2 é o Crash 1 em outra afinação, e Tom 3 e Surdo vêm da mesma gravação.
- Em Forte ou Leve, parte das peças tem uma só tomada por intensidade. Uma microvariação de afinação (até 0,4%) evita golpes idênticos, mas não equivale a várias gravações.
- No toque e no mouse não há pedal: na prática, bater no chimbal fechado vale pelo chimbal no pé quando o ritmo pede.
- Em aparelho muito lento, carregar um kit pela primeira vez com o metrônomo ligado pode atrasar um ou dois cliques.
- Músicas têm limite de 20 minutos por faixa, porque são abertas inteiras na memória. Arquivos protegidos (DRM) e links de streaming não funcionam. Em velocidade reduzida, as batidas podem variar até cerca de 20 ms e o som perde um pouco de nitidez.
- O metrônomo não acompanha a música sozinho: acerte o BPM pelo Tap.
- MIDI foi testado com eventos simulados, não com equipamento físico. Safari/iPhone não oferecem Web MIDI.
- As peças são imagens fixas de um modelo 3D: não dá para girar a câmera. Uma peça movida leva a própria imagem e a ferragem estica até o chão, mas sombras e reflexos continuam os do lugar original.
- As gravações ficam no armazenamento local do navegador: exporte o WAV do que quiser guardar.

## Licenças e créditos
As amostras e as fontes são de terceiros, com licenças livres. A lista completa está em [LICENCAS.md](LICENCAS.md) e, no simulador, no botão **Licenças e créditos** (tela de abertura e aba Ajustes).

| Biblioteca | Autor | Licença |
|---|---|---|
| AVL-Drumkits 1.1 | Glen MacArthur | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |
| MuldjordKit (kit Metal) | Lars Muldjord, "Drum samples provided by DrumGizmo.org" | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Unruly, Big Rusty e Swirly Drums | Karoryfer Samples | CC0 1.0 |
| Virtuosity Drums / VSCO 2 Pro | sfzinstruments | CC0 1.0 |
| uzu-drumkit | Mot4i, Switch Angel e Ludens | Unlicense |
| Fontes Barlow | The Barlow Project Authors | [OFL 1.1](fonts/OFL-Barlow.txt) |

As amostras foram modificadas (veja o que mudou em LICENCAS.md).
