# Origem e licença das amostras

Todas as peças acústicas são gravações reais. O kit eletrônico usa gravações de sons analógicos/modulares processados.
As bibliotecas têm licença livre declarada no repositório de origem. A exceção é o chimbal aberto do Metal, indicado na tabela.

| Onde é usada | Biblioteca e autor | Licença | Origem |
|---|---|---|---|
| Kit clássico (tambores, crashes, condução, splash), splash dos kits rock e metal, palmas | **AVL-Drumkits 1.1**, Glen MacArthur | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | bandshed.net/avldrumkits, via github.com/oramics/sampled |
| Kit clássico: chimbal | **Unruly Drums**, Karoryfer Samples | CC0 1.0 | github.com/sfzinstruments/karoryfer.unruly-drums |
| Kit rock; china do clássico; aro e chimbal no pé do metal | **Big Rusty Drums**, Karoryfer Samples | CC0 1.0 | github.com/sfzinstruments/karoryfer.big-rusty-drums |
| Kit jazz e percussão extra | **Virtuosity Drums** / VSCO 2 Pro | CC0 1.0 | github.com/sfzinstruments/virtuosity_drums |
| Kit jazz: splash e china | **Swirly Drums**, Karoryfer Samples | CC0 1.0 | github.com/sfzinstruments/karoryfer.swirly-drums |
| Kit metal, exceto as peças indicadas nas outras linhas | **MuldjordKit**, Lars Muldjord (versão FreePats) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | github.com/freepats/muldjordkit |
| Kit metal: chimbal aberto | Áudio fornecido pelo responsável pelo projeto | Origem não informada; sem licença de reutilização declarada | arquivo próprio |
| Kit eletrônico | **uzu-drumkit**, Mot4i, Switch Angel e Ludens | Unlicense (domínio público) | github.com/tidalcycles/uzu-drumkit |

Crédito exigido pelos autores do MuldjordKit: **"Drum samples provided by DrumGizmo.org."**

## Modificações feitas
Soma dos microfones, equalização, saturação leve de pico (bumbos rock e metal), corte do silêncio inicial, encurtamento
das caudas com fade, ajuste de afinação em algumas peças e conversão para MP3 VBR. O processo completo está em
`tools/build_samples.py`.

## O que isso significa na prática
- Tocar, gravar e publicar **música** feita com o simulador: livre, inclusive com as amostras da AVL.
- **Exceção, kit Metal:** desde 2021 os autores do MuldjordKit exigem crédito nos créditos do álbum ou da música: "Drum samples provided by DrumGizmo.org". Vale também para peças do Metal levadas a outro kit.
- Redistribuir o simulador: mantenha este arquivo. O arquivo único `dist/bateria-virtual.html` já leva este texto dentro dele (tela Licenças e créditos). As amostras derivadas do AVL-Drumkits continuam sob CC BY-SA 3.0.

## Aviso original do AVL-Drumkits (mantido a pedido do autor)
> AVL-Drumkits. Created by: Glen MacArthur 2015. Website: http://www.bandshed.net/avldrumkits/
> License: CC-BY-SA with the following exception: The by-sa condition is imperative if you modify the samples themselves or create new sample libraries with this licensed product. However, produced music and other non-sample-library works can be licensed freely. Attribution means keeping all authors information and this readme-file or its content in the release. If you want to create a fork, a modified version, of this sample library you have to release and distribute it under a different name. http://creativecommons.org/licenses/by-sa/3.0/

## Fontes tipográficas
Barlow e Barlow Semi Condensed, The Barlow Project Authors, SIL Open Font License 1.1 (`fonts/OFL-Barlow.txt`).

## Imagens
Os kits, cenários e logotipos do palco são originais deste projeto, modelados e renderizados por `tools/render`. Nenhuma foto, marca ou imagem de terceiros foi usada.

## Marca nos pratos

O logo Zildjian desenhado nos pratos é marca registrada da Avedis Zildjian Company. Aparece só como ilustração: este projeto não tem vínculo, patrocínio nem aprovação da empresa, e os sons não são necessariamente de pratos dela.
