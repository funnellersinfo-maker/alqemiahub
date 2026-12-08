// ============================================================
// ALQEMIA — Fuente única de verdad de la marca (brand.ts)
// Todo el texto conceptual vive aquí: PUV, misión, visión,
// los 7 valores, los 7 pilares y el glosario de la economía
// colaborativa. Cualquier superficie (Manifiesto, landing,
// portal de Aliados) debe leer desde estas constantes para
// que toda la comunidad maneje el mismo idioma.
// ============================================================

/** Línea de método del gremio. */
export const BRAND_LINE = "Aprende · Implementa · Conecta · Crece"

/** Cierre conceptual de marca. */
export const BRAND_PROMISE = "No vendemos solamente conocimiento. Construimos oportunidades."

/** Propuesta única de valor (documento conceptual maestro). */
export const BRAND_PUV =
  "ALQEMIA transforma el aprendizaje digital en oportunidades reales de negocio. Integramos formación, comunidad, herramientas tecnológicas, proyectos y alianzas estratégicas en un mismo ecosistema para que las personas puedan aprender, implementar, crecer y generar ingresos en la economía digital."

/** Misión. */
export const BRAND_MISION =
  "Democratizar el acceso al conocimiento, la tecnología y las oportunidades del mundo digital, conectando personas, herramientas y experiencias para impulsar emprendedores, desarrollar negocios y crear nuevas oportunidades de crecimiento económico."

/** Visión. */
export const BRAND_VISION =
  "Convertirnos en un ecosistema referente de emprendimiento digital en Latinoamérica, conectando talento, conocimiento, tecnología y oportunidades para formar una comunidad de personas capaces de crear, desarrollar y escalar negocios sostenibles en la nueva economía digital."

/** Intro editorial del ecosistema (sección pilares). */
export const BRAND_ECOSYSTEM_INTRO =
  "Somos la plataforma integral que conecta educación, tecnología, emprendimiento y oportunidades comerciales para impulsar la nueva economía digital. No nos limitamos a enseñar: conectamos el conocimiento con la implementación, las herramientas con los negocios y las personas con oportunidades reales de crecimiento."

/** Los 7 valores de marca (nombre + significado, sin iconos: el UI decide el glifo). */
export const BRAND_VALORES: { nombre: string; significado: string }[] = [
  { nombre: "Transformación", significado: "Convertimos el conocimiento en acción y resultados." },
  { nombre: "Innovación", significado: "Adoptamos nuevas tecnologías y modelos de negocio." },
  { nombre: "Colaboración", significado: "Crecemos mediante alianzas y conocimiento compartido." },
  { nombre: "Autonomía", significado: "Impulsamos personas capaces de construir sus propias oportunidades." },
  { nombre: "Accesibilidad", significado: "Acercamos herramientas y conocimientos a más personas." },
  { nombre: "Integridad", significado: "Actuamos con transparencia, responsabilidad y coherencia." },
  { nombre: "Crecimiento", significado: "Promovemos el aprendizaje y la evolución constante." },
]

/** Los 7 pilares del ecosistema (esencia + dónde vive en la plataforma). */
export const BRAND_PILARES: { nombre: string; esencia: string; viveEn: string }[] = [
  {
    nombre: "Academy",
    esencia: "Formación práctica que convierte teoría en habilidades vendibles.",
    viveEn: "Classroom",
  },
  {
    nombre: "Community",
    esencia: "La comunidad que acompaña, impulsa y celebra cada avance.",
    viveEn: "Muro · En Vivo",
  },
  {
    nombre: "Market",
    esencia: "Productos y oportunidades para vender y monetizar desde el día uno.",
    viveEn: "Mercado · Códigos",
  },
  {
    nombre: "Tools",
    esencia: "Herramientas tecnológicas y de IA para operar como los grandes.",
    viveEn: "Herramientas · El Oráculo",
  },
  {
    nombre: "Projects",
    esencia: "Proyectos y emprendimientos reales que nacen dentro del ecosistema.",
    viveEn: "Mercado · Partners",
  },
  {
    nombre: "Growth",
    esencia: "Crecimiento medible: experiencia, niveles y evolución constante.",
    viveEn: "XP · Niveles · Logros",
  },
  {
    nombre: "Partners",
    esencia: "Alianzas, afiliados y oportunidades comerciales compartidas.",
    viveEn: "Partners · Portal de Aliados",
  },
]

/** Glosario del idioma común: economía colaborativa. */
export const BRAND_IDIOMA: { termino: string; definicion: string }[] = [
  {
    termino: "Economía colaborativa",
    definicion:
      "No competimos: compartimos. Todos crecen cuando el ecosistema crece — el conocimiento, las herramientas y las oportunidades se ponen al servicio de la red.",
  },
  {
    termino: "Alquimia",
    definicion:
      "El arte de transmutar lo que sabes en lo que ganas. Cada clase vista, cada herramienta usada y cada conexión hecha se convierte en valor real.",
  },
  {
    termino: "Aliado",
    definicion:
      "El miembro que no solo aprende: implementa y vende. Promociona los servicios del ecosistema y gana comisiones por cada oportunidad que materializa.",
  },
  {
    termino: "Partner",
    definicion:
      "El servicio estratégico del catálogo: la oferta comercial del ecosistema que los aliados presentan al mercado con material y respaldo de marca.",
  },
  {
    termino: "XP",
    definicion:
      "La experiencia que gana quien actúa: aprender, publicar, vender y colaborar suma puntos, sube tu nivel y te acerca al siguiente rango del gremio.",
  },
  {
    termino: "Ecosistema",
    definicion:
      "Siete pilares que funcionan como una sola marca. No vendemos cursos: construimos el terreno donde los negocios nacen, crecen y escalan.",
  },
]
