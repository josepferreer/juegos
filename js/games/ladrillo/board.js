// Tablero y cartas de Ladrillo. Todo propio: nombres de calles, barrios y textos de las cartas.
// La versión rápida usa el tablero de 24 casillas; la completa (40) se añadirá con el mismo formato.

export const BARRIOS = {
  co: { name: 'Las Afueras', color: '#FF6B5B', ink: '#2a0b07' },
  ro: { name: 'La Estación', color: '#FF8FC8', ink: '#33091f' },
  mo: { name: 'Casco Antiguo', color: '#FFD15C', ink: '#2a2108' },
  tu: { name: 'El Puerto', color: '#4FD1C5', ink: '#06231f' },
  li: { name: 'El Ensanche', color: '#C8A8F0', ink: '#1a1033' },
  az: { name: 'El Centro', color: '#6EA8FF', ink: '#071a38' },
};

const calle = (g, n, p) => ({ t: 'calle', g, n, p });

// Recorrido en el sentido del juego: la casilla 0 es la Salida (esquina de abajo a la derecha).
export const BOARD24 = [
  { t: 'salida', n: 'Salida' },
  calle('co', 'Camino del Molino', 80),
  { t: 'carta', deck: 'sorpresa', n: 'Sorpresa' },
  calle('co', 'Calle del Horno', 100),
  { t: 'metro', n: 'Línea 1', p: 200 },
  calle('ro', 'Calle de la Estación', 120),
  { t: 'comisaria', n: 'Comisaría' },
  calle('ro', 'Avenida del Ferrocarril', 140),
  { t: 'serv', n: 'Compañía de luz', p: 150, icon: 'bulb' },
  calle('mo', 'Calle de San Roque', 160),
  { t: 'impuesto', n: 'IBI', amount: 100 },
  calle('mo', 'Plaza de la Iglesia', 180),
  { t: 'parking', n: 'Parking' },
  calle('tu', 'Calle de los Pescadores', 200),
  { t: 'carta', deck: 'barrio', n: 'Barrio' },
  calle('tu', 'Paseo Marítimo', 220),
  { t: 'metro', n: 'Línea 2', p: 200 },
  calle('li', 'Calle del Carmen', 240),
  { t: 'acomisaria', n: '¡A comisaría!' },
  calle('li', 'Avenida de la Constitución', 260),
  { t: 'serv', n: 'Compañía de agua', p: 150, icon: 'droplet' },
  calle('az', 'Calle Mayor', 300),
  { t: 'impuesto', n: 'Plusvalía', amount: 100 },
  calle('az', 'Plaza del Ayuntamiento', 350),
];

export const BOARDS = { 24: BOARD24 };

// Efectos: money (+ cobra / − paga), each (cada jugador te da), to (ir a una casilla, cobrando si pasas
// por la Salida), back (retroceder), metro (al metro más cercano, pagando el doble), jail (a comisaría),
// free (salir gratis de comisaría), repairs (por cada casa / hotel).
export const DECKS = {
  sorpresa: [
    { text: 'Avanza hasta la Salida y cobra 200.', fx: { to: 0 } },
    { text: 'Retrocede 3 casillas.', fx: { back: 3 } },
    { text: 'Coge la línea de metro más cercana. Si tiene dueño, le pagas el doble.', fx: { metro: true } },
    { text: 'Multa por aparcar en doble fila: paga 30.', fx: { money: -30 } },
    { text: 'Te toca un rasca del quiosco: cobra 50.', fx: { money: 50 } },
    { text: 'Obras en tus calles: paga 25 por casa y 100 por hotel.', fx: { repairs: [25, 100] } },
    { text: 'Sales gratis de comisaría. Guárdala para cuando haga falta.', fx: { free: true } },
    { text: 'Te pillan colándote en el metro. Ve directo a comisaría.', fx: { jail: true } },
    { text: 'Da un paseo hasta la Plaza de la Iglesia.', fx: { toName: 'Plaza de la Iglesia' } },
    { text: 'Te apetece ver el mar: ve al Paseo Marítimo.', fx: { toName: 'Paseo Marítimo' } },
    { text: 'El seguro te devuelve un dinero: cobra 100.', fx: { money: 100 } },
    { text: 'Rompes el móvil. Paga 80 por la pantalla.', fx: { money: -80 } },
  ],
  barrio: [
    { text: 'Es tu cumpleaños: cada jugador te da 10.', fx: { each: 10 } },
    { text: 'Devolución de Hacienda: cobra 50.', fx: { money: 50 } },
    { text: 'Vendes la bici de segunda mano: cobra 40.', fx: { money: 40 } },
    { text: 'Factura del dentista: paga 100.', fx: { money: -100 } },
    { text: 'Fiestas del barrio: pagas la cuota de 50.', fx: { money: -50 } },
    { text: 'Herencia de una tía lejana: cobra 100.', fx: { money: 100 } },
    { text: 'Derrama de la comunidad: paga 40 por casa y 115 por hotel.', fx: { repairs: [40, 115] } },
    { text: 'Ganas el concurso de tortillas: cobra 20.', fx: { money: 20 } },
    { text: 'Sales gratis de comisaría. Guárdala para cuando haga falta.', fx: { free: true } },
    { text: 'Te olvidas las llaves y llamas al cerrajero: paga 60.', fx: { money: -60 } },
    { text: 'Avanza hasta la Salida y cobra 200.', fx: { to: 0 } },
    { text: 'Invitas a una ronda en el bar: paga 10 a cada jugador.', fx: { each: -10 } },
  ],
};
