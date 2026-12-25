# Gestor financeiro

Painel para gerir dinheiro: adicionar, gastar, criar cofres com objetivos e mover dinheiro entre eles. Cada cofre é um frasco que se enche de líquido.

Abre o `index.html` no navegador. Não precisa de instalação nem de servidor.

- Fora do Claude, os dados ficam só no navegador onde o abres. Usa **Guardar cópia** e **Repor cópia** para os levar para outro sítio.
- Publicado como página do Claude, os dados ficam na conta de quem a abre.
- Não está ligado a nenhum banco.

| Ficheiro | O que faz |
| --- | --- |
| `core.js` | Regras do dinheiro: saldos, validação, histórico |
| `store.js` | Onde os dados são guardados |
| `water.js` | Simulação da água e das moedas |
| `app.js` | Ecrã e interação |

Testes: `node --test`
