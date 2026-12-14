# PharmaTrace UI

🇪🇸 Español · [🇬🇧 English](README.en.md)

Interfaz web de [PharmaTrace](https://github.com/gastonhp1/PharmaTrace) sobre **Hyperledger Fabric**
(React + Vite + MUI). Habla únicamente con la API REST del backend (`backend/` del repo principal);
no se conecta a la red Fabric ni maneja identidades: el backend es custodial y firma cada operación
con la identidad de la organización que corresponde (el dueño del lote, quien lo recibe, el regulador).

![Panorama de la red: custodia por organización, retiros y lotes por vencer](docs/screenshots/inicio.png)

## Qué se puede hacer

| Pantalla | Ruta | Qué hace |
| --- | --- | --- |
| Panorama | `/` | Cuántos lotes tiene cada eslabón de la cadena, lotes en cuarentena, retiros del mercado y lotes próximos a vencer |
| Vademécum de lotes | `/batches/:batchId?` | Índice alfabético de todos los lotes con filtros por texto y por estado. Cada lote abre su ficha: rótulo, recorrido, unidades, divisiones y entregas a pacientes, acciones (despachar, recibir, dividir, dispensar, liberar de la cuarentena, retirar), condiciones comerciales e historial |
| Registrar lote | `/register` | Alta de un lote por el laboratorio (GTIN de 8 a 14 dígitos, vencimiento, unidades) |
| Cargamentos | `/cargo/:cargoId?` | Armar un cargamento con varios lotes, despacharlo, recibirlo o disolverlo |
| Cadena de frío | `/coldchain/:cargoId?` | Veredicto de la valija IoT, última lectura, eventos y prueba de Merkle de cada lectura; configuración del operador |
| Avisos | `/notifications` | Lo que cada org tiene que atender: retiros, cadena de frío rota, lotes en cuarentena, envíos en camino. Filtra por organización y por críticos, y se actualiza sola cada 15 s |
| Verificar | `/verificar` | **Pública, para el paciente.** Escanea el DataMatrix de la caja con la cámara (o se cargan GTIN y lote a mano) y muestra el veredicto: en regla, retirado, vencido, en cuarentena, cadena de frío rota o lote desconocido. Acepta `?code=` para abrirla desde un QR. Sin menú ni clave. Desde la ficha de un lote, «Ver como paciente» la abre con ese lote |

El buscador de la barra superior encuentra lotes por producto, número de lote, GTIN o ID desde cualquier pantalla.

El vademécum: todos los lotes de la red, ordenados por producto:

![Índice alfabético de lotes](docs/screenshots/lotes.png)

La ficha de un lote que recorrió la cadena completa, con su historial de transacciones:

![Ficha de un lote dispensado](docs/screenshots/lote.png)

Cargamentos (los lotes se mueven juntos) y cadena de frío con el veredicto de la valija:

![Cargamento](docs/screenshots/cargamento.png)

![Cadena de frío comprometida](docs/screenshots/cadena-de-frio.png)

En el celular y con tema oscuro (se sigue el del sistema):

<img src="docs/screenshots/cadena-de-frio-mobile.png" alt="Cadena de frío en el celular, tema oscuro" width="300">

> Las capturas se sacaron contra el backend Express real con un **ledger simulado** (las reglas del
> chaincode reescritas en JS) y datos de demo; no contra una red Fabric levantada. Son anteriores a
> la cuarentena, las unidades y los avisos, que todavía no tienen captura.

## Cómo corre

```bash
npm install
cp .env.example .env     # y ajustá VITE_API_URL si la API no está en :3001
npm run dev              # http://localhost:5173
```

Con la red Fabric y el backend levantados (ver `fabric/` y `backend/` en el repo principal).

### Clave de API

El backend exige el header `x-api-key` en toda escritura (y para leer condiciones comerciales,
que son privadas). El UI **no la lleva en el bundle**: se carga en runtime con el botón de la llave
del menú y vive solo en esa pestaña (`sessionStorage`). Sin clave, lo único que falla son las
escrituras, con el mensaje «La clave de API falta o es incorrecta».

### Variables (`.env`)

| Variable | Para qué |
| --- | --- |
| `VITE_API_URL` | URL de la API (por defecto `http://localhost:3001`). En la imagen Docker es `/`: la API en el mismo origen, detrás del ingress. |
| `VITE_API_KEY` | Opcional, solo desarrollo local: valor por defecto de la clave. Todo `VITE_*` queda visible en el bundle; en un deploy real dejalo vacío. |

## Reglas que el UI respeta

Las aplica el chaincode; el UI solo muestra lo que tiene sentido y traduce los errores.

- **Cadena de custodia:** Laboratorio → Droguería → Farmacia. Cada despacho va al siguiente rol y el
  lote queda *en tránsito* hasta que el destino lo recibe. Un lote en tránsito sigue figurando con
  quien lo despachó.
- **Estados del lote:** Registrado → En tránsito → En droguería → En farmacia → Dispensado. El
  retiro del mercado lo firma el regulador y es definitivo; un lote retirado en tránsito igual
  tiene que recibirse para cerrar el tránsito. Aparte está *En cuarentena* (ver abajo).
- **Retiro de un lote dividido:** retirar un lote retira también todos los que se dividieron de él,
  estén donde estén; lo ya dispensado no se toca.
- **Cargamentos:** los lotes de un cargamento se despachan y reciben juntos; un lote suelto de un
  cargamento no se mueve solo. Un cargamento retirado no se despacha: se disuelve y se deja afuera
  el lote.
- **Dispensar:** el backend guarda solo el hash SHA-256 de la referencia del paciente, nunca el valor.
  Se puede dispensar una cantidad de unidades o, dejando el campo vacío, todas las que quedan. Los
  lotes registrados antes de que existieran las cantidades se dispensan enteros y no se dividen.
- **Condiciones comerciales** (precio, moneda, cantidad): viven en colecciones privadas. Solo las ven
  el vendedor y el comprador de cada tramo; cualquiera puede verificar si unos valores coinciden con
  el hash público sin ver los reales.
- **Unidades:** los lotes se registran con sus unidades. Quien tiene un lote en la mano (no en viaje
  ni en un cargamento) lo puede dividir: pasa unidades a un lote nuevo con el mismo número de lote y
  vencimiento, enlazado al original, que se despacha por su cuenta. La ficha muestra las divisiones y
  las entregas a pacientes.
- **Cuarentena:** los lotes que llegan en un cargamento con la cadena de frío rota quedan *En
  cuarentena*: no se despachan, no se dividen ni se dispensan. La ficha muestra el motivo, con link a la
  cadena de frío del cargamento, y el regulador decide: los libera (vuelven al estado que tenían) o los
  retira. Un cargamento monitoreado se recibe con el monitoreo ya cerrado.
- **Cadena de frío:** la valija firma cada lectura (P-256); las lecturas se anclan en bloques con una
  raíz de Merkle. El veredicto pasa de *Monitoreando* a *Cumple* o *Comprometida* (precinto roto o
  más tiempo fuera de rango que el que tolera la política) y, al cerrar el monitoreo, es definitivo.

## Estructura

```
src/
├── api.js              Cliente de la API: errores como excepciones con mensaje en español
├── errorMessages.js    Traduce los errores del chaincode y del backend
├── apiKey.js           Clave de API en runtime (sessionStorage)
├── domain.js           Organizaciones, estados, acciones posibles y formatos
├── theme.js            Paleta y tipografías (Source Serif 4 + IBM Plex, servidas desde el bundle)
├── hooks/              useAction ({ loading, error, data }) y useCatalog (todos los lotes de la red)
├── components/         Layout, GlobalSearch, RecordHeader, Section, CustodyStepper, BatchActions, ...
└── pages/              Dashboard, Batches, Register, Cargo, ColdChain, Notifications, Verify
```

## Scripts

`npm run dev` · `npm run build` · `npm run preview` · `npm run lint`

## Versiones

- **v2** (esta): rediseño tipo vademécum. Índice alfabético, ficha de lote como monografía, buscador
  global y panorama con retiros y vencimientos. Después se sumaron la cuarentena por cadena de frío,
  la página de Avisos y las unidades con división de lotes, que necesitan el backend de PharmaTrace
  con los PRs #20 y #22 (registrar un lote exige las unidades).
- **v1**: primera versión sobre la API REST de Fabric (commit `a57a287`).

## Estado de las pruebas

El UI se probó de punta a punta con Playwright (28 flujos: índice y buscador, ciclo completo de un
lote, retiro, cargamentos, condiciones privadas, cadena de frío, errores traducidos, API caída, móvil) contra el
backend Express real con un ledger simulado. **No** se probó contra una red Fabric real ni contra el
chaincode Go: las políticas de endorsement y las identidades MSP quedan sin cubrir hasta tener la red.

La cuarentena, los avisos y las unidades se probaron después con lint, build y un navegador contra
una API simulada (las respuestas armadas a mano), no con los 28 flujos ni contra una red real. Del
lado del backend, esas reglas sí corren contra la red Fabric real en la CI del repo principal.
