# Gestor financeiro

Painel para gerir dinheiro. Adicionas o que tens, crias um cofre para cada coisa que queres e vês os frascos a encher.

### [Abrir o painel](https://claude.ai/artifact/XTyuqKsgtqS5Ya7nqcptQv)

![O painel no computador, com o total e quatro cofres](imagens/computador.png)

## Meter dinheiro num cofre

![Moedas a cair no cofre das férias e a água a subir](imagens/moedas.gif)

## Evolução

![Gráfico do total nos últimos 30 dias](imagens/evolucao.png)

## No telemóvel, em modo escuro

<img src="imagens/telemovel.png" width="320" alt="O painel no telemóvel em modo escuro">

Os valores nas imagens são de exemplo.

## Usar a partir destes ficheiros

Em **Code**, escolhe **Download ZIP**, extrai a pasta e abre o `index.html` no navegador. Não precisa de instalação nem de servidor.

- Aberto assim, os dados ficam só nesse navegador. Usa **Guardar cópia** e **Repor cópia** para os levar para outro sítio.
- Aberto pelo link do painel, os dados ficam na conta Claude de quem o abre.
- Não está ligado a nenhum banco.

## Código

| Ficheiro | O que faz |
| --- | --- |
| `core.js` | Regras do dinheiro: saldos, validação, histórico |
| `store.js` | Onde os dados são guardados |
| `water.js` | Simulação da água e das moedas |
| `app.js` | Ecrã e interação |

Testes: `node --test`
