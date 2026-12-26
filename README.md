# Minha Estante

Aplicativo estático. A entrada pública, identidade PWA, dados e arquivos já existentes permanecem na raiz.

## Verificação

- Node.js 22 ou superior, Chrome instalado e `npm install`.
- `npm test`: testes de dados e transporte, sem conta real.
- `npm run test:browser`: navegação, formulários e layout em 320, 360, 768 e 1440 px, com dados sintéticos.
- `npm run verify`: sintaxe dos scripts, existência das referências locais e todas as verificações anteriores.

A publicação deve ocorrer somente depois dos testes aprovados; a revisão de dados reais no aparelho não é substituída pela simulação.
