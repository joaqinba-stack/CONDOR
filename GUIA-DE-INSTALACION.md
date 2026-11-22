# Guía de instalación — Tienda personal de contenido (proyecto "Condor")

> **Para quien la recibe:** abrí esta carpeta con un asistente de programación con IA (por
> ejemplo Claude Code, Cursor o similar) y pedile: *"Leé GUIA-DE-INSTALACION.md y guiame para
> instalar y publicar esta tienda, paso por paso"*. La IA hace la parte técnica; vos solo vas a
> tener que crear algunas cuentas, copiar unas claves y tomar algunas decisiones.

---

## 0. Instrucciones para la IA que ejecuta esta guía

Sos el asistente técnico de una creadora de contenido de Argentina que no programa. Tu trabajo
es instalar, configurar y publicar esta tienda en su computadora y en internet, explicando cada
paso en español rioplatense y en palabras simples.

Reglas:

1. **Avanzá por fases y verificá cada una** antes de pasar a la siguiente (cada fase tiene su
   "Cómo verificar"). Si algo falla, diagnosticá y corregí antes de seguir.
2. **Las cuentas las crea ella, no vos.** Registrarse en un servicio, aceptar términos, cargar
   una tarjeta, verificar identidad o cambiar DNS son pasos que hace ella. Vos le decís
   exactamente dónde hacer clic y qué copiar.
3. **Las claves nunca van en el código ni en el chat público.** Van en `.env.local` (en su
   computadora) o en las variables de entorno del hosting. Nunca hagas commit de `.env*`.
4. **El material es contenido para adultos y privado.** No subas fotos, videos ni los archivos
   de `importar/out/`, `public/demo/` o `material-original/` a ningún repositorio público. Ya están en `.gitignore`: respetalo.
5. **No cambies las reglas de negocio** (precios, CRM, etc.) sin que ella lo pida. Están
   descriptas en la sección 11.
6. **Antes de cualquier acción con costo o irreversible** (contratar un plan, borrar datos,
   cambiar DNS, poner el sitio en producción), explicale qué va a pasar y esperá su "sí".
7. Al terminar cada fase, contale en 2 o 3 líneas qué quedó hecho y qué sigue.

---

## 1. Qué es y en qué estado está

Una **tienda web propia** donde la creadora vende sus videos y fotos a sus seguidores, con pago
único. El comprador paga, recibe un email con un link de acceso (sin contraseña) y ve lo que
compró online, dentro de la página, sin botón de descarga.

**Ya hecho y probado (en modo demo):**

- Tienda con diseño oscuro tipo galería (grilla de portadas con adelantos que se reproducen).
- Catálogo de **67 videos** importados de su perfil de ManyVids (título, descripción, precio,
  duración, etiquetas), con **portadas y adelantos** ya bajados. Además 3 productos de fotos.
- Precios: los videos de menos de US$ 5 pasaron a **US$ 5**; los 4 gratis siguen gratis.
- Productos **gratis** ("Obtener gratis": el fan deja su email y recibe el acceso).
- **Etiquetas** clickeables que filtran la tienda.
- **Aviso de mayoría de edad (18+)** antes de mostrar cualquier imagen.
- Compra, entrega por email, biblioteca del comprador, reembolsos que quitan el acceso.
- **Panel de administración** (`/admin`): productos, ventas, importación masiva, ajustes.
- **CRM "«Perro»"**: reconoce solo a los mejores compradores, les da 72 h de acceso anticipado
  a los videos nuevos y les manda avisos automáticos (sección 11).
- Español e inglés automático según el navegador.
- 69 tests automáticos pasando.

**Falta (lo hace esta guía, junto con ella):**

1. Crear las cuentas y cargar las claves (base de datos, videos, emails, hosting).
2. Publicar el sitio en su dominio.
3. Importar el catálogo en la base real y **subir los 67 videos completos** (los tiene ella; no
   se pueden bajar de ManyVids sin comprarlos).
4. **Medio de pago para contenido adulto.** La tienda hoy trae Mercado Pago y PayPal, que **no
   permiten** vender contenido sexual explícito (PayPal cierra la cuenta y retiene el saldo).
   Hay que integrar un procesador para adultos (CCBill o Segpay) — ver sección 8.
5. Cargar los datos reales: nombre del sitio, textos de "Sobre", contacto, foto de perfil.

---

## 2. Qué hay en el paquete

```
condor/
├── GUIA-DE-INSTALACION.md   ← esta guía
├── README.md                 ← documentación técnica general
├── app/                      ← páginas y API (Next.js)
│   ├── page.tsx              tienda (grilla)
│   ├── v/[slug]/             página de cada producto
│   ├── ver/[slug]/           reproductor / galería del comprador (protegido)
│   ├── biblioteca/           compras del fan + su estatus «Perro»
│   ├── admin/                panel: videos, ventas, importar, «Perros», ajustes
│   ├── api/checkout/         inicia una compra
│   ├── api/webhooks/         avisos de Mercado Pago, PayPal y Bunny
│   ├── api/cron/crm/         chequeo diario del CRM
│   ├── edad/                 aviso 18+
│   └── avisos/baja/          baja de avisos del CRM
├── components/               piezas de interfaz
├── lib/                      lógica: pagos, accesos, emails, Bunny, CRM, base de datos
│   ├── payments/             Mercado Pago y PayPal (acá se suma el procesador para adultos)
│   ├── crm/                  reglas y motor del CRM «Perro»
│   └── store/                acceso a datos (Supabase en producción, memoria en demo)
├── proxy.ts                  aviso 18+ (corre antes de cada página)
├── supabase/migrations/      0001 a 0004: estructura de la base (se ejecutan en orden)
├── tests/                    tests automáticos
├── importar/                 scripts de importación desde ManyVids
│   └── out/                  ← DATOS Y MEDIOS (privado)
│       ├── manyvids.json / manyvids.xlsx   texto del catálogo original
│       ├── catalogo.json                   catálogo listo para importar a la tienda
│       └── medios/<id>/                    portada y adelanto de cada video
├── public/demo/              ← medios del modo demo (privado)
├── material-original/        ← fotos y videos originales que mandó ella (privado)
├── .env.example              lista de todas las variables de configuración
└── vercel.json               chequeo diario del CRM en Vercel
```

`node_modules/` y `.next/` **no vienen** en el paquete: se generan con `npm install` y
`npm run build`.

---

## 3. Requisitos

En la computadora donde se instala:

| Herramienta | Versión | Para qué | Cómo verificar |
|---|---|---|---|
| Node.js | 20 o más (recomendado 22 LTS) | correr la tienda | `node -v` |
| npm | viene con Node | instalar dependencias | `npm -v` |
| Git | cualquiera reciente | subir el código al hosting | `git --version` |
| ffmpeg | opcional | solo para volver a preparar portadas y adelantos | `ffmpeg -version` |

Instalar Node desde <https://nodejs.org> (botón "LTS"). En Windows, aceptar todo por defecto.

**Cuentas que va a necesitar** (todas tienen plan gratis o barato para empezar):

| Servicio | Para qué | Costo aproximado |
|---|---|---|
| Supabase | base de datos y fotos privadas | gratis al empezar |
| Bunny.net (Stream) | guardar y reproducir los videos protegidos | por uso, pocos dólares/mes |
| Resend | mandar los emails | gratis hasta 3.000/mes |
| Vercel (o un servidor propio) | publicar la página | plan Pro para uso comercial |
| GitHub | guardar el código (repositorio **privado**) | gratis |
| Dominio (ej. nic.ar, Namecheap) | la dirección de la tienda | según dominio |
| CCBill o Segpay | cobrar contenido adulto | comisión por venta (sección 8) |

---

## Fase A — Probarla en su computadora (modo demo)

Sin ninguna cuenta configurada, la tienda corre en **modo demo**: muestra el catálogo real con
portadas y adelantos, simula los pagos y muestra los emails en la terminal.

1. Descomprimir el paquete (por ejemplo en `Documentos/condor`).
2. Abrir una terminal en esa carpeta e instalar dependencias:
   ```bash
   npm install
   ```
3. Arrancar en modo demo, con un email de administradora de prueba:
   - macOS / Linux:
     ```bash
     ADMIN_EMAILS=admin@demo.local npm run dev
     ```
   - Windows (PowerShell):
     ```powershell
     $env:ADMIN_EMAILS="admin@demo.local"; npm run dev
     ```
4. Abrir <http://localhost:3000>.

**Cómo verificar:**
- Aparece el aviso 18+; al confirmar se ve la grilla con 70 productos.
- En un producto con precio, "Pagar con Mercado Pago" lleva a un **pago simulado**.
- "Ingresar" con `admin@demo.local` → aparece el botón "Modo demo: entrar sin email" → entra.
  Ir a `/admin`: se ven Productos, Ventas, «Perros», Importar, Ajustes.
- En `/admin/perros` hay fans de ejemplo (son ficticios, solo existen en la demo).
- Tests: `npm test` → deben pasar todos (69).

> En demo los datos se pierden al reiniciar. Es solo para mirar y probar.

---

## Fase B — Decisiones previas (con ella)

Antes de crear cuentas, definir y anotar:

1. **Nombre del sitio** (hoy dice "Condor") y **dominio** (ej. `sunombre.com`).
2. **Email de contacto** y **email de administradora** (con el que entra a `/admin`).
3. **Cotización del dólar** para los precios en pesos (hoy 1.450).
4. **Textos de presentación** (ver sección 7.4).
5. **Foto de perfil** para la página "Sobre".
6. **Medio de pago para adultos**: pedir alta en CCBill y/o Segpay **ya**, porque la aprobación
   tarda (sección 8). Mientras tanto se puede publicar con los productos gratis o en pausa.

---

## Fase C — Cuentas y configuración

Crear el archivo de configuración a partir del ejemplo:

```bash
cp .env.example .env.local
```

Generar dos claves aleatorias (una para `SESSION_SECRET`, otra para `CRON_SECRET`):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Completar `.env.local` a medida que se crean las cuentas. Tabla completa al final de esta fase.

### C.1 Supabase (base de datos)

1. Ella crea un proyecto en <https://supabase.com> (región: São Paulo, la más cercana).
2. **SQL Editor** → pegar y ejecutar **en este orden**, uno por uno:
   1. `supabase/migrations/0001_init.sql` — tablas base y bucket público `covers`.
   2. `supabase/migrations/0002_fotos.sql` — productos de fotos y bucket privado `fotos`.
   3. `supabase/migrations/0003_etiquetas.sql` — etiquetas e ID de ManyVids.
   4. `supabase/migrations/0004_crm.sql` — CRM «Perro» y acceso anticipado.
3. **Project Settings → API**: copiar *Project URL* → `SUPABASE_URL` y la clave
   *service_role* → `SUPABASE_SERVICE_ROLE_KEY` (es secreta: da acceso total).

**Cómo verificar:** en *Table Editor* existen `videos`, `orders`, `entitlements`, `settings`,
`login_tokens`, `product_images`, `crm_status`, `crm_messages`, `crm_optout`. En *Storage*
existen los buckets `covers` (público) y `fotos` (privado).

### C.2 Bunny.net (videos)

Crear cuenta en <https://bunny.net>. En **Stream**, crear **dos bibliotecas**:

**a) Videos completos (protegida)**, por ejemplo `tienda-completos`:
- *Security*: activar **Embed view token authentication** y copiar la *Token authentication
  key* → `BUNNY_TOKEN_AUTH_KEY`. Activar *Block direct url file access* y en *Allowed domains*
  poner su dominio.
- *API*: *Video Library ID* → `BUNNY_LIBRARY_ID`; *API Key* → `BUNNY_API_KEY`;
  *Read-Only API Key* → `BUNNY_READONLY_API_KEY`.
- *Webhooks*: `https://SU-DOMINIO/api/webhooks/bunny`.

**b) Adelantos (pública)**, por ejemplo `tienda-adelantos`:
- *Encoding*: activar **MP4 fallback ANTES de subir el primer adelanto** (solo se genera al
  procesar; los subidos antes no lo tienen y no se ven en la grilla).
- *API*: *Video Library ID* → `BUNNY_TRAILER_LIBRARY_ID`; *API Key* →
  `BUNNY_TRAILER_API_KEY`; *Read-Only API Key* → `BUNNY_TRAILER_READONLY_API_KEY`;
  *CDN Hostname* (ej. `vz-abc123.b-cdn.net`, sin https) → `BUNNY_TRAILER_CDN_HOST`.
- *Webhooks*: la misma URL de arriba.

**Cómo verificar:** en `/admin/ajustes` (con el sitio corriendo y `.env.local` cargado),
"Bunny: videos completos" y "Bunny: tráilers" dicen **Listo**.

### C.3 Resend (emails)

1. Cuenta en <https://resend.com> → **Domains** → agregar su dominio y cargar en su proveedor de
   dominio los registros DNS que indica (lo hace ella; la IA le dicta cada registro).
2. Crear una *API Key* → `RESEND_API_KEY`.
3. `EMAIL_FROM` con una dirección de ese dominio: `Su Nombre <hola@sudominio.com>`.

**Cómo verificar:** el dominio figura como *Verified*. Hacer un "Ingresar" de prueba y que llegue
el email (revisar spam la primera vez).

### C.4 Código en GitHub (repositorio privado)

1. Ella crea una cuenta en <https://github.com> y un repositorio **privado** nuevo.
2. Desde la carpeta del proyecto:
   ```bash
   git init
   git add .
   git commit -m "Tienda: primera versión"
   git branch -M main
   git remote add origin https://github.com/USUARIA/REPO.git
   git push -u origin main
   ```
3. Verificar en GitHub que **no** se subieron `importar/out/`, `public/demo/` ni
   `material-original/` (están en `.gitignore`), ni ningún archivo `.env`.

### C.5 Publicar el sitio

**Opción recomendada: Vercel**

1. En <https://vercel.com> → *Add New Project* → importar el repositorio de GitHub.
2. *Settings → Environment Variables*: cargar **todas** las variables de `.env.local` (tabla
   abajo). `NEXT_PUBLIC_SITE_URL` = `https://sudominio.com`.
3. *Settings → Domains*: conectar el dominio (ella carga los DNS que indica Vercel).
4. Volver a desplegar (*Deployments → Redeploy*).
5. El chequeo diario del CRM queda programado solo por `vercel.json` (usa `CRON_SECRET`).
6. Para uso comercial corresponde el plan **Pro** de Vercel.

**Opción B: su propio servidor (VPS con Linux)**

```bash
# en el servidor, con Node 22 instalado
git clone https://github.com/USUARIA/REPO.git tienda && cd tienda
cp .env.example .env.local   # completar con las claves
npm ci
npm run build
npx pm2 start "npm start -- -p 3000" --name tienda && npx pm2 save
```

- Poner un proxy web (Nginx o Caddy) con HTTPS delante del puerto 3000.
- Programar el chequeo diario del CRM (crontab):
  ```
  17 12 * * * curl -s -H "Authorization: Bearer EL_CRON_SECRET" https://sudominio.com/api/cron/crm
  ```

**Cómo verificar:** `https://sudominio.com` muestra el aviso 18+ y, al confirmar, una tienda
**vacía** (todavía sin productos: se cargan en la Fase D). El cartel "Modo demo" **no** aparece.

### Tabla de variables

| Variable | Qué es | De dónde sale |
|---|---|---|
| `NEXT_PUBLIC_SITE_NAME` | nombre del sitio | decisión (Fase B) |
| `NEXT_PUBLIC_SITE_URL` | dirección con https | su dominio |
| `NEXT_PUBLIC_AVATAR_URL` | foto de perfil para "Sobre" (URL pública) | subir la imagen al bucket `covers` y copiar su URL |
| `CONTACT_EMAIL` | email de contacto visible | decisión |
| `ADMIN_EMAILS` | quiénes entran a `/admin` (separados por coma) | decisión |
| `AGE_GATE` | aviso 18+ (`on`/`off`) | dejar `on` |
| `SESSION_SECRET` | clave de sesiones | generar (comando arriba) |
| `CRON_SECRET` | clave del chequeo diario del CRM | generar |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | base de datos | C.1 |
| `BUNNY_*` | videos | C.2 |
| `RESEND_API_KEY`, `EMAIL_FROM` | emails | C.3 |
| `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` | Mercado Pago | **no usar para contenido explícito** (sección 8) |
| `PAYPAL_*` | PayPal | **no usar para contenido explícito** (sección 8) |

---

## Fase D — Cargar el contenido

### D.1 Importar el catálogo (67 videos)

1. Entrar a `https://sudominio.com/ingresar` con el email de administradora y luego a
   `/admin/importar`.
2. Paso 1, **Importar catálogo**: elegir el archivo `importar/out/catalogo.json` → "Importar 67
   productos". Crea los productos como **borradores** con título, descripción, precios en
   dólares y pesos, etiquetas, y trae su portada y su adelanto desde ManyVids a Supabase y Bunny.
   No duplica: se puede repetir sin problema si se corta.
3. Si algún producto dice "Creado (sin portada / sin adelanto)", revisar que Bunny y Supabase
   estén bien configurados y volver a correr (los ya creados no se repiten; la portada se puede
   subir a mano editando el producto).

> Si ManyVids dejara de servir las portadas o adelantos, están todos bajados en
> `importar/out/medios/<id>/` (`cover.jpg`, `trailer.mp4`, `preview.mp4`) para subirlos a mano.

### D.2 Subir los videos completos

1. Juntar los archivos originales en una carpeta. Conviene **renombrar cada archivo con el número
   de ManyVids** (columna "ID ManyVids" de `importar/out/manyvids.xlsx`), por ejemplo
   `7893201.mov`. Si no, la tienda los asocia por un nombre parecido al título.
2. `/admin/importar` → paso 2, **Subir los videos completos** → elegir varios archivos → revisar
   la lista (cada archivo con su producto) → "Subir".
3. **No cerrar la pestaña** mientras sube (son unos 82 GB en total; conviene hacerlo de a tandas
   y con buena conexión). Si se corta, se puede retomar.
4. Cada producto se **publica solo** cuando Bunny termina de procesar su video. Al publicarse, el
   CRM le da 72 h de acceso anticipado a los «Perros».

### D.3 Fotos

`/admin/videos` → "Nuevo producto" → "Fotos" → elegir una o varias → dejar marcada "Generar la
portada difuminada" (para no regalar la foto en la tienda).

Las fotos de ejemplo de la demo (y los originales) están en `material-original/` y en
`public/demo/`.

### D.4 Datos que faltan cargar

| Qué | Dónde se cambia |
|---|---|
| Nombre del sitio | variable `NEXT_PUBLIC_SITE_NAME` |
| Texto de presentación de la tienda (arriba a la derecha) | `lib/i18n.ts` → `intro` e `intro_2` (español y `en`) |
| Texto de "Sobre" y "Cómo funciona" | `lib/i18n.ts` → `about_text`, `about_how_1..3` |
| Foto de perfil | variable `NEXT_PUBLIC_AVATAR_URL` |
| Email de contacto | variable `CONTACT_EMAIL` |
| Cotización del dólar | `/admin/ajustes` |
| Títulos, descripciones, precios, etiquetas de cada producto | `/admin/videos` → Editar |
| Versión en inglés de cada producto (opcional) | `/admin/videos` → Editar → "Versión en inglés" |

---

## Fase E — Verificación final (antes de anunciar la tienda)

- [ ] Aviso 18+ aparece en una ventana de incógnito; sin confirmar no se ve ninguna imagen.
- [ ] La tienda muestra los productos publicados con portada y adelanto.
- [ ] Un producto gratis: "Obtener gratis" → llega el email → el link abre el video.
- [ ] Una compra de prueba con el medio de pago real en modo prueba (sección 8) → llega el email
      → el video se reproduce en `/biblioteca` → un reembolso quita el acceso.
- [ ] `/admin/ventas` muestra la venta.
- [ ] `/admin/perros` carga; "Revisar ahora" no da error.
- [ ] El chequeo diario responde: `curl -H "Authorization: Bearer EL_CRON_SECRET" https://sudominio.com/api/cron/crm` devuelve `{"ok":true,...}`.
- [ ] `/admin/ajustes` muestra todo en **Listo** (salvo Mercado Pago/PayPal si no se usan).

---

## 8. Medio de pago para contenido adulto (pendiente de integrar)

**Mercado Pago y PayPal no sirven para este catálogo.** PayPal prohíbe vender contenido sexual
digital y puede cerrar la cuenta reteniendo el saldo; Mercado Pago puede suspender cuentas. La
tienda los trae porque el proyecto empezó con contenido no explícito.

Opciones (ninguna confirma públicamente que acepte vendedores de Argentina: hay que preguntar):

| Opción | Costo aprox. | Notas |
|---|---|---|
| **CCBill** | 10,8–14,5 % por venta | el más usado por sitios propios; cobertura mundial |
| **Segpay** | 4–15 % | fuerte en Europa y EE. UU. |
| Verotel / Epoch | similar | alternativas |
| Cripto (ej. NOWPayments) | 0,5–1 % | complemento; pocos compradores pagan así |

Para retirar el dinero: transferencia internacional, Paxum, Skrill o cripto.

Requisitos que piden estos procesadores: verificación de mayoría de edad de los compradores
(proveedores como Yoti o VerifyMy), constancia de edad y consentimiento de todas las personas que
aparecen en cada video, términos y condiciones, política de reembolsos y contacto visibles.

**Tarea para la IA, cuando ella tenga la cuenta aprobada:** integrar el procesador siguiendo el
mismo patrón que Mercado Pago y PayPal:

1. Nuevo módulo `lib/payments/<procesador>.ts`: crear el pago (página de pago alojada del
   procesador, con el ID de la orden como referencia) y verificar la firma de sus avisos.
2. Nueva ruta `app/api/webhooks/<procesador>/route.ts`: al recibir un pago aprobado y verificado,
   llamar a `fulfillOrder()` de `lib/fulfill.ts` (es idempotente y ya dispara email y CRM); ante
   reembolso o contracargo, `refundOrder()`.
3. En `app/api/checkout/route.ts` y `components/BuyPanel.tsx`: agregar el proveedor y quitar
   Mercado Pago/PayPal para productos explícitos.
4. Agregar `"<procesador>"` al tipo `Provider` (`lib/types.ts`) y al `check` de `orders.provider`
   con una migración nueva (`0005_...sql`).
5. Tests como los de `tests/fulfill.test.ts` y `tests/signatures.test.ts`. Probar en el modo de
   prueba del procesador antes de cobrar de verdad.

---

## 9. Mantenimiento y herramientas extra

| Tarea | Cómo |
|---|---|
| Volver a extraer el catálogo de ManyVids (solo texto) | `npm run importar:manyvids` |
| Recalcular precios / pesos | `node importar/preparar.mjs 1450` (cotización como argumento) |
| Volver a bajar portadas y adelantos | `node importar/medios.mjs` (necesita ffmpeg) |
| Revisar que todo funcione | `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` |
| Respaldo de la base | Supabase → *Database → Backups* (planes pagos) o exportar tablas |

---

## 10. Problemas comunes

| Síntoma | Causa probable | Solución |
|---|---|---|
| Aparece "Modo demo" en el sitio publicado | faltan `SUPABASE_URL` o `SUPABASE_SERVICE_ROLE_KEY` en el hosting | cargarlas y volver a desplegar |
| No llegan emails | dominio no verificado en Resend, o falta `RESEND_API_KEY` | verificar dominio; revisar spam |
| Los adelantos no se ven en la grilla | MP4 fallback desactivado en la biblioteca de adelantos | activarlo y volver a subir esos adelantos |
| El video comprado dice "se está procesando" | Bunny todavía codifica | esperar; en `/admin/videos` → "Actualizar estado" |
| No puede entrar a `/admin` | su email no está en `ADMIN_EMAILS` | agregarlo y volver a desplegar |
| La importación dice "sin portada/sin adelanto" | Supabase o Bunny mal configurados, o ManyVids no respondió | revisar `/admin/ajustes`; volver a importar (no duplica) |
| El CRM no manda avisos de vencimiento | el chequeo diario no corre | revisar `CRON_SECRET` y el cron (Vercel o crontab) |
| "Ya te enviamos un link" al ingresar | límite anti-abuso (1 link por minuto) | esperar un minuto |

---

## 11. Todo lo que se trabajó (historial y reglas)

### 11.1 Tienda y diseño
- Next.js 16 + TypeScript + Tailwind. Diseño oscuro, editorial, inspirado en un portfolio de
  referencia: grilla tipo masonry, cursor circular, transiciones con desenfoque.
- Página de producto con adelanto y panel de compra; el medio de pago sugerido depende del país
  (Argentina → pesos; resto → dólares).
- Biblioteca del comprador; reproductor protegido (URL firmada de Bunny que vence); galería de
  fotos protegida (URLs firmadas del bucket privado). Sin botón de descarga.
- Acceso por **link mágico** de un solo uso (sin contraseñas); sesiones firmadas.

### 11.2 Pagos y entrega
- Precio siempre tomado de la base (el navegador no lo puede cambiar).
- Un pago solo cuenta cuando lo confirma el medio de pago (firma del aviso + consulta a su API).
- Entrega idempotente (`lib/fulfill.ts`): avisos repetidos no duplican accesos ni emails.
- Reembolso o contracargo → se quita el acceso.
- Productos gratis: acceso directo por email, sin medio de pago.

### 11.3 Catálogo e importación
- Extracción del **texto** del perfil público de ManyVids: 67 videos (57 horizontales + 10
  verticales), 225 etiquetas, bundle mensual (US$ 40, 66 videos). Sin datos de compradores ni
  comentarios.
- **Regla de precios:** pagos de menos de US$ 5 → US$ 5 (20 videos: 1,99 ×7, 2,99 ×9, 3,99 ×3,
  4,99 ×1). Gratis siguen gratis (4). Pesos = dólares × cotización, redondeado a la centena.
- Portadas y adelantos públicos bajados (67 + 67). Los videos completos no son públicos.
- `/admin/importar`: importación sin duplicados + subida masiva de completos con asociación por
  número de ManyVids o título.

### 11.4 Fotos, etiquetas y 18+
- Productos de tipo **fotos** (pack o suelta), bucket privado, portada difuminada automática.
- **Etiquetas** por producto, filtro en la tienda (`/?etiqueta=...`).
- **Aviso 18+** en `proxy.ts`: no se envía ninguna página del catálogo hasta confirmar.

### 11.5 CRM «Perro»
El estado de cada fan es una función de su historial de compras (`lib/crm/rules.ts`).

| Vía | Gana | Vence |
|---|---|---|
| Comprador frecuente | 2 videos con menos de 20 días entre uno y otro | 20 días después de su última compra |
| Alto gasto | más de US$ 500 (el contador vuelve a 0 al ganarla) | 100 días, +20 por cada video comprado mientras la tiene |
| Racha | 4 videos en 40 días | cuando deja de tener 4 en los últimos 40 días |

Si cumple varias, vale la que da más tiempo. Criterios agregados: cuentan solo compras pagadas
(no gratis ni reembolsadas); pesos → dólares con la cotización de Ajustes; si vuelve a pasar los
US$ 500 estando activa, vale el vencimiento mayor.

Disparadores automáticos (cada mensaje sale una sola vez; todos con link de baja):

| Disparador | Acción |
|---|---|
| Se publica un video | 72 h solo para «Perros» (el resto no lo ve ni lo puede comprar) |
| Gana la etiqueta | email de bienvenida con sus beneficios |
| Entra a su biblioteca | ve su estatus y los días que le quedan |
| Faltan 5 días | email con el contador y videos sugeridos |
| Sale un video parecido (≥ 2 etiquetas en común, o la mitad) | aviso personal |
| Pierde la etiqueta | email con lo que necesita para recuperarla |

Se revisa con cada compra/reembolso y una vez por día (`/api/cron/crm`). Panel en
`/admin/perros`: lista por gasto, vía, días restantes, última compra, total, ingreso promedio y
retención mensual, vista previa de plantillas y registro de envíos.

### 11.6 Seguridad
- Acceso a cada producto decidido en el servidor (`lib/access.ts`).
- Base con RLS activado sin políticas: solo el servidor la lee.
- Links de acceso y de baja firmados; el de acceso es de un solo uso.
- Subidas directas del navegador a Bunny / Supabase con permisos firmados (las claves nunca
  llegan al navegador).

---

## 12. Resumen para ella (en una página)

1. **Probala en tu computadora** (Fase A): instalar Node, `npm install`, `npm run dev`.
2. **Pedí ya el alta** en CCBill o Segpay (tarda).
3. **Creá las cuentas** (Fase C): Supabase, Bunny, Resend, GitHub (privado), Vercel y tu
   dominio. La IA te dice dónde copiar cada clave.
4. **Publicá** el sitio (Fase C.5).
5. **Cargá tu contenido** (Fase D): importar el catálogo y subir tus 67 videos completos.
6. **Probá una compra** (Fase E) y anunciá tu tienda.
