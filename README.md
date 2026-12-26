# VendIA

Página que crea anuncios para Instagram, Facebook, WhatsApp y TikTok a partir de la foto de un producto.

## Cómo funciona

1. La persona sube una foto. La página la achica en el celular o la computadora antes de enviarla.
2. Elige qué vende, la red social y el tono, y completa los datos del producto.
3. La función `generar-anuncio` le pide el anuncio a la IA (Claude) y lo devuelve listo para copiar.

Si algo falla, la página lo explica y ofrece **Reintentar** sin perder la foto ni los datos.

## Archivos

| Archivo | Qué es |
| --- | --- |
| `index.html` | La página completa |
| `netlify/functions/generar-anuncio.mjs` | La función que habla con la IA |
| `netlify.toml` | Configuración de Netlify |
| `tests/` | Pruebas automáticas |

## Publicar en Netlify

1. Conectá este repositorio a un sitio de Netlify. No hace falta comando de build.
2. En la configuración del sitio, en las variables de entorno, cargá `ANTHROPIC_API_KEY` con la clave de la API de Anthropic. Nunca la escribas en el código.
3. Volvé a publicar el sitio para que tome la clave.

## Seguridad y límites

- El modelo, las instrucciones y los límites están fijos en la función. El navegador solo manda la foto, las opciones elegidas y los datos del producto.
- La función solo acepta pedidos hechos desde la misma página.
- Cada persona puede pedir hasta 10 anuncios por minuto.
- Conviene poner además un tope de gasto mensual en la consola de Anthropic.

## Si deja de generar anuncios

El detalle técnico de cada falla queda en Netlify, en los registros de la función `generar-anuncio`. Lo más común:

- **401**: la clave está mal o fue dada de baja.
- **400 con aviso de crédito**: falta saldo en la cuenta de Anthropic.
- **404**: Anthropic retiró el modelo. Hay que cambiar `MODELO` en la función por uno [vigente](https://platform.claude.com/docs/en/about-claude/model-deprecations).

## Pruebas

Con Node 22 o posterior, sin instalar nada y sin gastar saldo:

```
node --test
```
