# Catálogos: origem e licença

## Exercícios

`exercises.v1.json` é gerado por `scripts/build-catalog.mjs` a partir do catálogo de exercícios da Praxis.

O texto e a estrutura dos exercícios (nomes, músculos, equipamento e instruções) vêm do dataset
[`hasaneyldrm/exercises-dataset`](https://github.com/hasaneyldrm/exercises-dataset), distribuído sob a licença MIT:

> MIT License
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
> documentation files (the "Software"), to deal in the Software without restriction, including without limitation
> the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to
> permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of
> the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
> WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
> COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
> OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Só texto e estrutura. **Nenhuma mídia** do dataset é usada: as animações (GIFs) são © Gym visual e não têm licença
para o Jota Fit. As imagens do app são o mapa muscular desenhado com
[`react-body-highlighter`](https://github.com/GV79/react-body-highlighter) (MIT).

Nomes em português, apelidos de academia e correções de músculo-alvo dos exercícios mais comuns são curadoria do
Jota Fit (`src/lib/catalog/aliases.js`).

## Alimentos

`foods.v1.json` é gerado por `scripts/build-food-catalog.mjs` a partir do seed BR da Praxis
(`api/nutritionSeedBr.js`): valores típicos por porção, aproximações de tabelas como TACO e USDA e de rótulos
comuns. Não é laudo de laboratório; o app avisa "Valores aproximados; não substitui nutricionista".
Os apelidos curtos ("pão", "frango", "macaxeira") são curadoria do Jota Fit (`src/lib/food/aliases.js`).

Produtos lidos pelo código de barras vêm do [Open Food Facts](https://world.openfoodfacts.org) (dados sob a
Open Database License) e ficam guardados só nos alimentos de quem leu.

## Skills

`skills.v1.json` é gerado por `scripts/build-skills.mjs` a partir de `content/skills/*.yaml`: trilhas, ordem,
critérios, dicas e erros comuns são curadoria do Jota Fit. Os pictogramas das trilhas são desenho próprio do app.
Nenhuma mídia de terceiros.
