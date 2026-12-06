# Jota Fit: abertura fase 1

> **Histórico.** Este roteiro registra o trabalho de 23/11. A documentação de 06/12/2026, base `42c6d0e`, descreve como a abertura e as leituras por rota funcionam hoje. [Arquitetura atual](../../ARQUITETURA.md#do-navegador-aos-dados)

Base publicada: f4fc388. Não publicar durante o teste.

1. Escrever testes de precedência do card Hoje: continuável no cache mesmo com programa/stat carregando, estado desconhecido/erro não oferece começar, ausência confirmada continua permitindo rotação.
2. Testar leitura de sessão ativa: resultado local positivo imediato, vazio sem prova não equivale a ausência, ausência recente comprovada funciona com sinal ruim, permissão negada não vira vazio.
3. Testar bootstrap do perfil: perfil por UID vem do cache antes da rede; cache vazio não cria conta; só ausência confirmada pode criar; refresh não bloqueia a abertura nem troca a identidade de outra conta.
4. Pintar scaffold neutro durante JS, autenticação e perfil sem habilitar ações ou expor dados. Marcas locais e sem identificação distinguem entrada, auth resolvida, fonte do perfil, shell útil e ação principal.
5. Rodar regressões reais, testes completos, lint, build e regras em emulador. Sem publicar; comparar desempenho no iPhone posteriormente.
