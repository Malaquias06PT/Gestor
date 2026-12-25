# Gestor financeiro

Painel para gerir dinheiro. Adicionas o que tens, crias um cofre para cada coisa que queres e vês os frascos a encher.

### [Abrir o painel](https://malaquias06pt.github.io/Gestor/)

![O painel no computador, com o total e quatro cofres](imagens/computador.png)

## Meter dinheiro num cofre

![Moedas a cair no cofre das férias e a água a subir](imagens/moedas.gif)

## Valores que se repetem todos os meses

![Ordenado, renda e poupança registados sozinhos todos os meses](imagens/mensal.png)

No dia certo, o painel regista o valor quando o abres. Se não houver dinheiro que chegue, avisa e espera.

## Evolução

![Gráfico do total nos últimos 30 dias](imagens/evolucao.png)

## No telemóvel

<img src="imagens/telemovel.png" width="320" alt="O painel no telemóvel">

Os valores nas imagens são de exemplo.

## Usar a partir destes ficheiros

Em **Code**, escolhe **Download ZIP**, extrai a pasta e abre o `index.html` no navegador. Não precisa de instalação nem de servidor.

- Sem entrar na conta, os dados ficam só no navegador onde abres o painel. Usa **Guardar cópia** e **Repor cópia** para os levar para outro lado.
- Com uma conta (botão **Entrar**, e-mail e palavra-passe), ficam online e aparecem em todos os aparelhos onde entrares. Só tu os podes ver.
- Não está ligado a nenhum banco.

## Código

| Ficheiro | O que faz |
| --- | --- |
| `core.js` | Regras do dinheiro: saldos, validação, histórico |
| `store.js` | Onde os dados são guardados |
| `cloud.js` | Conta e dados online (Firebase) |
| `config.js` | Que projeto Firebase usar. Com `null`, não há login |
| `firestore.rules` | Regras que só deixam cada pessoa ver os seus dados |
| `water.js` | Simulação da água e das moedas |
| `icone.svg` | Ícone do site |
| `app.js` | Ecrã e interação |

Testes: `node --test`
