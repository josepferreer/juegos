// Banco del Impostor, montado como red.
// Cada línea es «Palabra: pista, pista, pista, pista». Toda palabra con línea propia se puede jugar.
// Los enlaces cuentan en los dos sentidos: si «Avión» tiene la pista «Maleta» y «Maleta» también
// se juega, «Avión» pasa a ser una pista de «Maleta» sin escribirla.
// Las pistas que no tienen línea propia (verbos, adjetivos, ideas) solo sirven como pista.
// Reglas (las comprueba scripts/check-impostor.mjs): una palabra jugable no se repite, cada una
// tiene al menos MIN_PISTAS pistas, y ninguna pista es casi la misma palabra ni el tema.
export const MIN_PISTAS = 3;

const L = s => s.split('\n').map(x => x.trim()).filter(Boolean).map(line => {
  const i = line.indexOf(':');
  return { w: line.slice(0, i).trim(), rel: line.slice(i + 1).split(',').map(x => x.trim()).filter(Boolean) };
});

export const TEMAS = [
  {
    id: 'animales', name: 'Animales', words: L(`
      Perro: Correa, Paseo, Pelota, Hueso
      Gato: Ovillo, Siesta, Tejado, Bigotes
      Caballo: Montar, Herradura, Granja, Galope
      Vaca: Leche, Granja, Prado, Cencerro
      Cerdo: Barro, Granja, Jamón, Hocico
      Oveja: Lana, Pastor, Rebaño, Prado
      Gallina: Huevo, Granja, Plumas, Corral
      Pato: Estanque, Plumas, Charco, Pico
      León: Selva, Melena, Rey, Safari
      Tigre: Rayas, Selva, Garras, Naranja
      Elefante: Safari, África, Grande, Circo
      Jirafa: Cuello, Manchas, Sabana, Alto
      Mono: Plátano, Árbol, Selva, Travieso
      Oso: Miel, Hibernar, Bosque, Cueva
      Lobo: Aullar, Luna, Manada, Bosque
      Zorro: Astuto, Gallinero, Bosque, Cola
      Conejo: Zanahoria, Orejas, Madriguera, Saltar
      Ratón: Queso, Trampa, Agujero, Pequeño
      Serpiente: Veneno, Arrastrarse, Escamas, Desierto
      Cocodrilo: Río, Dientes, Escamas, Pantano
      Tortuga: Caparazón, Lenta, Playa, Vieja
      Rana: Charco, Saltar, Verde, Príncipe
      Delfín: Mar, Saltar, Listo, Acuario
      Tiburón: Aleta, Dientes, Mar, Miedo
      Ballena: Océano, Enorme, Chorro, Azul
      Pulpo: Tentáculos, Tinta, Mar, Ventosas
      Pingüino: Hielo, Frac, Polo, Frío
      Águila: Volar, Garras, Montaña, Vista
      Búho: Noche, Sabio, Árbol, Ojos
      Loro: Hablar, Colores, Jaula, Pirata
      Abeja: Miel, Flor, Picar, Colmena
      Mariposa: Flor, Alas, Colores, Jardín
      Hormiga: Trabajo, Fila, Pequeña, Azúcar
      Araña: Red, Patas, Rincón, Miedo
      Caracol: Concha, Lluvia, Lento, Baba
      Murciélago: Cueva, Noche, Vampiro, Volar
      Camello: Desierto, Joroba, Arena, Sed
      Canguro: Saltar, Bolsa, Australia, Cola
      Panda: Bambú, China, Blanco, Negro
      Ardilla: Bellota, Árbol, Cola, Bosque
      Medusa: Picar, Playa, Transparente, Mar
      Cangrejo: Pinzas, Playa, Arena, Roca
      Gaviota: Puerto, Mar, Graznar, Playa
    `),
  },
  {
    id: 'comida', name: 'Comida y bebida', words: L(`
      Pizza: Horno, Queso, Cena, Masa
      Hamburguesa: Pan, Carne, Ketchup, Patata
      Paella: Arroz, Domingo, Valencia, Marisco
      Tortilla: Huevo, Patata, Cebolla, Sartén
      Espaguetis: Tomate, Italia, Tenedor, Pasta
      Sushi: Japón, Arroz, Pescado, Palillos
      Ensalada: Lechuga, Tomate, Aceite, Verde
      Sopa: Cuchara, Caliente, Caldo, Invierno
      Bocadillo: Pan, Merienda, Jamón, Excursión
      Pan: Horno, Harina, Miga, Desayuno
      Queso: Ratón, Leche, Agujero, Francia
      Jamón: Cerdo, Pata, Cortar, Bocadillo
      Huevo: Gallina, Cáscara, Yema, Freír
      Patata: Freír, Tierra, Tortilla, Puré
      Tomate: Rojo, Ensalada, Huerto, Salsa
      Plátano: Mono, Amarillo, Canarias, Pelar
      Manzana: Árbol, Rojo, Gusano, Tarta
      Naranja: Zumo, Valencia, Vitamina, Gajos
      Fresa: Rojo, Nata, Primavera, Batido
      Sandía: Verano, Pepitas, Verde, Rojo
      Uva: Racimo, Vino, Nochevieja, Pasa
      Limón: Ácido, Amarillo, Zumo, Exprimir
      Zanahoria: Conejo, Naranja, Huerto, Vista
      Cebolla: Llorar, Capas, Ajo, Sofrito
      Arroz: Paella, Grano, Blanco, Sushi
      Chocolate: Cacao, Dulce, Marrón, Pascua
      Helado: Verano, Cucurucho, Frío, Bola
      Tarta: Cumpleaños, Vela, Nata, Porción
      Galleta: Leche, Merienda, Crujiente, Mojar
      Palomitas: Cine, Maíz, Microondas, Sal
      Churros: Chocolate, Desayuno, Feria, Azúcar
      Croquetas: Abuela, Bechamel, Freír, Tapa
      Miel: Abeja, Dulce, Cuchara, Oso
      Mantequilla: Tostada, Vaca, Untar, Nevera
      Aceite: Oliva, Sartén, Botella, Ensalada
      Sal: Mar, Pizca, Blanco, Palomitas
      Azúcar: Dulce, Café, Blanco, Terrón
      Pescado: Mar, Espinas, Lonja, Horno
      Pollo: Asado, Domingo, Muslo, Granja
      Kebab: Turquía, Noche, Salsa, Pan
      Gazpacho: Verano, Tomate, Frío, Andalucía
      Turrón: Navidad, Almendra, Duro, Diciembre
      Yogur: Nevera, Cuchara, Postre, Leche
      Café: Despertar, Taza, Mañana, Bar
      Leche: Vaca, Blanco, Desayuno, Vaso
      Zumo: Naranja, Exprimir, Desayuno, Vaso
      Agua: Sed, Botella, Grifo, Transparente
      Vino: Uva, Copa, Bodega, Tinto
      Cerveza: Caña, Espuma, Bar, Terraza
      Té: Taza, Inglaterra, Hojas, Tarde
      Refresco: Burbujas, Lata, Hielo, Gas
      Batido: Fresa, Leche, Pajita, Vaso
    `),
  },
  {
    id: 'casa', name: 'En casa', words: L(`
      Sofá: Siesta, Salón, Cojín, Tele
      Cama: Dormir, Almohada, Sábanas, Noche
      Almohada: Cama, Plumas, Dormir, Suave
      Mesa: Comer, Patas, Mantel, Silla
      Silla: Sentarse, Mesa, Patas, Respaldo
      Nevera: Frío, Cocina, Imán, Yogur
      Horno: Pizza, Calor, Asar, Pan
      Microondas: Calentar, Palomitas, Pitido, Rápido
      Lavadora: Ropa, Centrifugar, Detergente, Calcetines
      Ducha: Agua, Jabón, Champú, Mañana
      Bañera: Espuma, Patito, Agua, Relajarse
      Espejo: Reflejo, Baño, Peinarse, Cristal
      Lámpara: Luz, Bombilla, Mesilla, Encender
      Ventana: Cristal, Persiana, Vistas, Abrir
      Puerta: Llave, Abrir, Timbre, Entrada
      Llave: Puerta, Cerradura, Bolsillo, Perder
      Escoba: Barrer, Bruja, Polvo, Suelo
      Aspiradora: Polvo, Ruido, Alfombra, Enchufe
      Alfombra: Suelo, Pisar, Polvo, Persia
      Cortina: Ventana, Ducha, Tela, Correr
      Mando: Tele, Pilas, Sofá, Canal
      Plancha: Ropa, Arrugas, Calor, Vapor
      Sartén: Freír, Aceite, Huevo, Mango
      Cuchillo: Cortar, Afilado, Cocina, Filete
      Tenedor: Pinchar, Comer, Mesa, Espaguetis
      Cuchara: Sopa, Comer, Postre, Yogur
      Vaso: Agua, Beber, Cristal, Mesa
      Taza: Café, Asa, Desayuno, Té
      Plato: Comer, Mesa, Fregar, Hondo
      Grifo: Agua, Gotear, Fregadero, Abrir
      Toalla: Secarse, Playa, Ducha, Baño
      Jabón: Lavarse, Espuma, Manos, Burbujas
      Cepillo de dientes: Pasta, Baño, Mañana, Dentista
      Manta: Frío, Sofá, Invierno, Cama
      Armario: Ropa, Perchas, Dormitorio, Puertas
      Estantería: Libro, Baldas, Salón, Ordenar
      Chimenea: Fuego, Leña, Invierno, Papá Noel
      Jardín: Flor, Césped, Regar, Barbacoa
      Barbacoa: Carne, Verano, Humo, Domingo
      Buzón: Carta, Cartero, Llave, Portal
    `),
  },
  {
    id: 'objetos', name: 'Objetos', words: L(`
      Paraguas: Mojarse, Abrir, Charco, Nube
      Reloj: Hora, Tiempo, Alarma, Pared
      Gafas: Ver, Cristal, Nariz, Sol
      Mochila: Colegio, Espalda, Excursión, Libro
      Maleta: Viaje, Ruedas, Aeropuerto, Ropa
      Cartera: Dinero, Tarjetas, Bolsillo, Perder
      Bolígrafo: Escribir, Tinta, Papel, Firma
      Lápiz: Dibujar, Goma, Punta, Colegio
      Tijeras: Cortar, Papel, Pelo, Afiladas
      Libro: Leer, Páginas, Biblioteca, Historia
      Periódico: Noticias, Kiosco, Papel, Mañana
      Carta: Sobre, Sello, Buzón, Cartero
      Vela: Fuego, Cumpleaños, Cera, Apagón
      Cerilla: Fuego, Encender, Caja, Palo
      Linterna: Luz, Oscuridad, Pilas, Acampada
      Martillo: Clavo, Golpear, Herramienta, Carpintero
      Tornillo: Rosca, Destornillador, Apretar, Mueble
      Cuerda: Atar, Nudo, Tirar, Escalada
      Globo: Inflar, Cumpleaños, Aire, Explotar
      Pelota: Jugar, Redonda, Botar, Patio
      Muñeca: Juguete, Niña, Pelo, Vestido
      Peluche: Osito, Abrazar, Cama, Suave
      Dado: Parchís, Números, Lanzar, Suerte
      Moneda: Dinero, Cara, Cruz, Hucha
      Hucha: Ahorrar, Cerdito, Moneda, Romper
      Anillo: Dedo, Boda, Oro, Compromiso
      Collar: Cuello, Perlas, Perro, Joya
      Corona: Rey, Princesa, Oro, Cabeza
      Espada: Caballero, Luchar, Filo, Pirata
      Escalera: Subir, Peldaños, Pintor, Altura
      Candado: Cerrar, Llave, Bicicleta, Taquilla
      Bolsa: Compra, Plástico, Supermercado, Llevar
      Caja: Cartón, Mudanza, Regalo, Guardar
      Botella: Agua, Tapón, Vidrio, Mensaje
      Imán: Nevera, Metal, Atraer, Norte
      Brújula: Norte, Orientarse, Aguja, Explorador
      Mapa: Tesoro, Perderse, Calles, País
      Lupa: Detective, Aumentar, Pista, Cristal
      Pinzas: Ropa, Tender, Cejas, Cangrejo
      Cubo: Agua, Playa, Fregar, Arena
    `),
  },
  {
    id: 'lugares', name: 'Lugares', words: L(`
      Playa: Arena, Verano, Sol, Toalla
      Hospital: Médico, Bata, Dolor, Urgencia
      Biblioteca: Silencio, Libro, Estudiar, Estantería
      Supermercado: Carro, Cola, Comprar, Oferta
      Colegio: Profesor, Recreo, Pizarra, Deberes
      Cine: Pantalla, Oscuridad, Entrada, Estreno
      Aeropuerto: Avión, Maleta, Control, Vuelo
      Estación: Tren, Andén, Billete, Reloj
      Iglesia: Misa, Campanas, Boda, Cura
      Museo: Cuadro, Escultura, Visita, Guía
      Zoo: Jaula, León, Visita, Entrada
      Parque: Columpios, Banco, Árbol, Niños
      Piscina: Nadar, Bañador, Cloro, Verano
      Gimnasio: Pesas, Sudar, Entrenar, Máquinas
      Restaurante: Camarero, Menú, Cena, Reserva
      Bar: Caña, Tapa, Terraza, Copas
      Discoteca: Bailar, Música, Noche, Portero
      Farmacia: Medicinas, Receta, Cruz, Pastilla
      Panadería: Barra, Horno, Mañana, Cruasán
      Peluquería: Tijeras, Pelo, Secador, Corte
      Hotel: Habitación, Recepción, Vacaciones, Llave
      Cárcel: Barrotes, Preso, Celda, Fuga
      Castillo: Rey, Torre, Princesa, Murallas
      Granja: Vaca, Tractor, Gallina, Campo
      Bosque: Árbol, Lobo, Seta, Perderse
      Montaña: Nieve, Cima, Escalada, Excursión
      Isla: Mar, Barco, Náufrago, Palmera
      Desierto: Arena, Camello, Calor, Oasis
      Ciudad: Edificios, Tráfico, Calles, Ruido
      Pueblo: Plaza, Fiestas, Abuelos, Campo
      Oficina: Ordenador, Jefe, Reunión, Café
      Cocina: Fogones, Cena, Nevera, Delantal
      Baño: Ducha, Espejo, Toalla, Váter
      Ascensor: Subir, Botones, Planta, Encerrado
      Circo: Payaso, Carpa, Malabares, Trapecio
      Feria: Atracciones, Algodón, Noria, Casetas
      Estadio: Fútbol, Gradas, Afición, Gol
      Puerto: Barco, Mar, Pescador, Muelle
      Camping: Tienda, Acampada, Linterna, Verano
      Cementerio: Tumbas, Flor, Silencio, Fantasma
      Banco: Dinero, Cajero, Préstamo, Cuenta
      Ayuntamiento: Alcalde, Plaza, Boda, Papeles
      Teatro: Escenario, Actor, Telón, Aplausos
      Mercado: Puestos, Fruta, Mañana, Regatear
    `),
  },
  {
    id: 'transporte', name: 'Transporte', words: L(`
      Avión: Volar, Viaje, Nube, Maleta
      Coche: Conducir, Volante, Gasolina, Atasco
      Moto: Casco, Ruedas, Velocidad, Ruido
      Bicicleta: Pedalear, Casco, Ruedas, Cadena
      Tren: Vías, Estación, Vagón, Billete
      Metro: Subterráneo, Ciudad, Andén, Túnel
      Autobús: Parada, Conductor, Billete, Colegio
      Barco: Mar, Puerto, Vela, Marinero
      Helicóptero: Aspas, Rescate, Volar, Ruido
      Taxi: Amarillo, Bajada, Conductor, Noche
      Camión: Carga, Carretera, Grande, Mudanza
      Ambulancia: Sirena, Hospital, Urgencia, Herido
      Patinete: Eléctrico, Acera, Ruedas, Ciudad
      Submarino: Profundidad, Amarillo, Mar, Periscopio
      Cohete: Espacio, Luna, Despegar, Astronauta
      Globo aerostático: Cesta, Aire, Volar, Paisaje
      Tractor: Campo, Granja, Ruedas, Lento
      Caravana: Viaje, Camping, Carretera, Casa
      Velero: Viento, Mar, Regata, Mástil
      Canoa: Remar, Río, Agua, Pala
      Teleférico: Montaña, Cable, Cabina, Altura
      Grúa: Multa, Coche, Gancho, Obra
      Tranvía: Vías, Ciudad, Cable, Parada
      Monopatín: Ruedas, Trucos, Parque, Caídas
      Patines: Ruedas, Pista, Hielo, Caerse
      Limusina: Lujo, Boda, Larga, Famoso
      Furgoneta: Reparto, Mudanza, Carga, Puertas
      Ferry: Coche, Isla, Mar, Puerto
    `),
  },
  {
    id: 'profesiones', name: 'Profesiones', words: L(`
      Médico: Bata, Hospital, Receta, Fonendo
      Bombero: Rescate, Camión, Calor, Sirena
      Policía: Placa, Sirena, Ladrón, Esposas
      Profesor: Colegio, Pizarra, Examen, Deberes
      Dentista: Sonrisa, Bata, Consulta, Dolor
      Cocinero: Delantal, Restaurante, Gorro, Sartén
      Camarero: Bandeja, Bar, Propina, Mesa
      Peluquero: Tijeras, Pelo, Secador, Corte
      Piloto: Avión, Cabina, Volar, Aeropuerto
      Astronauta: Espacio, Cohete, Luna, Traje
      Granjero: Huerto, Vaca, Tractor, Campo
      Pescador: Caña, Barco, Red, Puerto
      Panadero: Horno, Harina, Madrugar, Barra
      Carpintero: Madera, Martillo, Serrín, Mueble
      Fontanero: Tuberías, Grifo, Fuga, Llave inglesa
      Electricista: Cables, Enchufe, Calambre, Luz
      Mecánico: Taller, Coche, Grasa, Herramienta
      Cartero: Carta, Buzón, Paquetes, Reparto
      Juez: Juicio, Martillo, Toga, Ley
      Abogado: Juicio, Traje, Defender, Ley
      Periodista: Noticias, Micrófono, Entrevista, Cámara
      Fotógrafo: Cámara, Flash, Boda, Posar
      Pintor: Brocha, Cuadro, Lienzo, Museo
      Cantante: Micrófono, Concierto, Canción, Escenario
      Actor: Película, Teatro, Papel, Guion
      Payaso: Circo, Nariz, Reír, Zapatos
      Mago: Varita, Chistera, Truco, Conejo
      Veterinario: Mascotas, Perro, Bata, Vacuna
      Enfermera: Hospital, Inyección, Cuidar, Turno
      Socorrista: Playa, Piscina, Silbato, Rescate
      Jardinero: Plantas, Regar, Tijeras, Césped
      Arquitecto: Planos, Edificio, Casa, Diseño
      Albañil: Ladrillo, Obra, Cemento, Casco
      Taxista: Coche, Carrera, Ciudad, Volante
      Azafata: Avión, Uniforme, Viaje, Pasajeros
      Detective: Lupa, Pista, Misterio, Gabardina
      Científico: Laboratorio, Bata, Experimento, Microscopio
      Futbolista: Pelota, Gol, Estadio, Equipo
      Bailarín: Ballet, Escenario, Puntillas, Música
    `),
  },
  {
    id: 'deportes', name: 'Deportes y juegos', words: L(`
      Fútbol: Estadio, Equipo, Balón, Gol
      Baloncesto: Canasta, Altura, Rebote, Triple
      Tenis: Raqueta, Red, Pista, Wimbledon
      Natación: Piscina, Bañador, Gafas, Largos
      Ciclismo: Bicicleta, Maillot, Etapa, Montaña
      Boxeo: Guantes, Ring, Golpe, Asalto
      Golf: Hoyo, Palo, Césped, Bola
      Esquí: Nieve, Montaña, Pistas, Invierno
      Surf: Ola, Tabla, Playa, Equilibrio
      Atletismo: Correr, Pista, Olimpiadas, Medalla
      Ajedrez: Rey, Tablero, Jaque, Torre
      Kárate: Kimono, Cinturón, Patada, Japón
      Voleibol: Red, Playa, Saque, Balón
      Balonmano: Portería, Lanzar, Pista, Pelota
      Rugby: Melé, Ovalado, Placaje, Barro
      Escalada: Cuerda, Roca, Pared, Arnés
      Patinaje: Cuchillas, Hielo, Piruetas, Pista
      Equitación: Caballo, Montar, Silla, Salto
      Maratón: Kilómetros, Correr, Meta, Cansancio
      Bolos: Pista, Bola, Pleno, Zapatos
      Dardos: Diana, Lanzar, Bar, Puntería
      Billar: Taco, Bola, Mesa, Tiza
      Pesca: Caña, Anzuelo, Río, Paciencia
      Senderismo: Montaña, Botas, Mochila, Ruta
      Yoga: Relajarse, Esterilla, Postura, Respirar
      Ping-pong: Pala, Mesa, Red, Pelota
      Waterpolo: Piscina, Gorro, Portería, Agua
      Paracaidismo: Avión, Saltar, Caída, Miedo
      Gimnasia: Aros, Volteretas, Flexibilidad, Olimpiadas
      Pádel: Pala, Pared, Pista, Cuatro
      Parchís: Dado, Fichas, Comer, Tablero
      Baraja: Póker, Repartir, Mesa, Trucos
      Puzle: Piezas, Paciencia, Encajar, Mesa
      Escondite: Contar, Buscar, Pillar, Niños
    `),
  },
  {
    id: 'fiestas', name: 'Fiestas y planes', words: L(`
      Navidad: Regalos, Familia, Cena, Diciembre
      Nochevieja: Uva, Campanadas, Brindis, Fiesta
      Reyes Magos: Regalos, Camello, Carbón, Cabalgata
      Cumpleaños: Tarta, Vela, Regalos, Fiesta
      Boda: Anillo, Traje, Banquete, Fiesta
      Halloween: Disfraz, Calabaza, Miedo, Caramelos
      Carnaval: Disfraz, Desfile, Máscara, Comparsa
      San Valentín: Amor, Rosa, Cena, Corazón
      Fallas: Fuego, Valencia, Petardos, Monumento
      Concierto: Escenario, Música, Entradas, Grupo
      Pícnic: Mantel, Campo, Bocadillo, Cesta
      Acampada: Tienda, Hoguera, Linterna, Saco
      Vacaciones: Verano, Viaje, Descanso, Playa
      Excursión: Mochila, Autobús, Bocadillo, Montaña
      Karaoke: Cantar, Micrófono, Letra, Desafinar
      Fuegos artificiales: Cielo, Colores, Ruido, Noche
      Disfraz: Carnaval, Halloween, Pirata, Fiesta
      Piñata: Palo, Caramelos, Cumpleaños, Romper
      Bautizo: Bebé, Iglesia, Padrinos, Agua
      Graduación: Toga, Birrete, Diploma, Fiesta
      Despedida de soltero: Fiesta, Boda, Amigos, Disfraz
      Romería: Virgen, Carreta, Campo, Fiesta
      Verbena: Música, Noche, Verano, Pueblo
      Mudanza: Caja, Camión, Casa nueva, Cansancio
      Lotería: Navidad, Décimo, Premio, Suerte
      Sorteo: Premio, Suerte, Papeletas, Ganador
    `),
  },
  {
    id: 'arte', name: 'Música y arte', words: L(`
      Guitarra: Cuerdas, Concierto, Canción, Acordes
      Piano: Teclas, Blanco, Negro, Conservatorio
      Batería: Tambor, Ruido, Baquetas, Ritmo
      Violín: Arco, Cuerdas, Orquesta, Hombro
      Trompeta: Soplar, Banda, Metal, Jazz
      Flauta: Soplar, Agujero, Colegio, Encantador
      Micrófono: Cantar, Escenario, Karaoke, Altavoz
      Orquesta: Director, Violín, Concierto, Teatro
      Ópera: Cantar, Teatro, Italia, Agudo
      Flamenco: Palmas, Guitarra, Andalucía, Volantes
      Rock: Guitarra, Melena, Cuero, Ruido
      Reguetón: Perreo, Bailar, Discoteca, Verano
      Cuadro: Museo, Marco, Pintura, Pared
      Escultura: Piedra, Museo, Mármol, Estatua
      Fotografía: Cámara, Flash, Recuerdo, Álbum
      Dibujo: Lápiz, Papel, Colores, Boceto
      Pintura: Brocha, Lienzo, Colores, Óleo
      Ballet: Puntillas, Tutú, Cisne, Bailarina
      Tambor: Golpear, Ritmo, Desfile, Palillos
      Acordeón: Fuelle, Teclas, Francia, Calle
      Arpa: Cuerdas, Ángel, Dorada, Grande
      DJ: Discoteca, Mezclar, Cascos, Fiesta
      Partitura: Notas, Pentagrama, Músico, Leer
      Altavoz: Volumen, Música, Ruido, Bluetooth
      Disco: Vinilo, Canciones, Aguja, Grupo
      Grafiti: Pared, Spray, Calle, Colores
      Poema: Versos, Rima, Amor, Libro
      Novela: Libro, Capítulos, Autor, Historia
      Cómic: Viñetas, Superhéroe, Dibujo, Bocadillo
    `),
  },
  {
    id: 'naturaleza', name: 'Naturaleza y clima', words: L(`
      Sol: Calor, Verano, Playa, Amarillo
      Luna: Noche, Lobo, Llena, Astronauta
      Estrella: Noche, Brillar, Cielo, Deseo
      Nube: Cielo, Lluvia, Blanco, Algodón
      Lluvia: Paraguas, Mojarse, Charco, Nube
      Nieve: Frío, Invierno, Montaña, Blanco
      Tormenta: Rayo, Trueno, Lluvia, Miedo
      Arcoíris: Colores, Lluvia, Sol, Cielo
      Viento: Aire, Molino, Cometa, Soplar
      Volcán: Lava, Erupción, Montaña, Canarias
      Río: Agua, Puente, Corriente, Pesca
      Lago: Agua, Barca, Pato, Montaña
      Mar: Olas, Sal, Barco, Azul
      Cascada: Agua, Caída, Ruido, Montaña
      Cueva: Oscuridad, Murciélago, Roca, Eco
      Árbol: Hojas, Tronco, Raíces, Sombra
      Flor: Pétalos, Primavera, Abeja, Jardín
      Rosa: Espinas, Rojo, Amor, San Valentín
      Girasol: Amarillo, Sol, Pipas, Campo
      Cactus: Pinchos, Desierto, Maceta, Agua
      Seta: Bosque, Otoño, Venenosa, Lluvia
      Hoja: Árbol, Otoño, Verde, Caer
      Piedra: Dura, Río, Tirar, Gris
      Arena: Playa, Desierto, Castillo, Reloj
      Hielo: Frío, Cubito, Resbalar, Polo
      Fuego: Calor, Llamas, Hoguera, Humo
      Hoguera: Fuego, San Juan, Leña, Acampada
      Primavera: Flor, Alergia, Marzo, Sol
      Verano: Calor, Playa, Vacaciones, Helado
      Otoño: Hojas, Seta, Lluvia, Castañas
      Invierno: Frío, Nieve, Abrigo, Navidad
      Terremoto: Temblor, Edificios, Miedo, Tierra
      Niebla: Gris, Mañana, Ver, Humedad
      Planeta: Espacio, Tierra, Órbita, Sol
      Eclipse: Sol, Luna, Oscuro, Gafas
      Selva: Árbol, Mono, Calor, Lianas
      Oasis: Desierto, Agua, Palmera, Espejismo
      Palmera: Playa, Coco, Isla, Alta
      Coco: Palmera, Duro, Isla, Agua
      Charco: Lluvia, Saltar, Botas, Mojarse
    `),
  },
  {
    id: 'ropa', name: 'Ropa', words: L(`
      Camiseta: Algodón, Manga, Verano, Estampado
      Pantalón: Piernas, Vaqueros, Cinturón, Bolsillos
      Falda: Corta, Plisada, Piernas, Escocés
      Vestido: Fiesta, Boda, Largo, Princesa
      Abrigo: Frío, Invierno, Botones, Perchero
      Chaqueta: Cremallera, Frío, Cuero, Mangas
      Bufanda: Cuello, Frío, Lana, Invierno
      Gorro: Cabeza, Lana, Frío, Orejas
      Guantes: Manos, Frío, Dedos, Boxeo
      Calcetines: Pies, Pareja, Perder, Lavadora
      Zapatos: Cordones, Pies, Tacón, Caminar
      Zapatillas: Deporte, Correr, Casa, Pies
      Botas: Lluvia, Charco, Montaña, Vaquero
      Chanclas: Playa, Piscina, Verano, Dedos
      Sombrero: Sol, Cabeza, Vaquero, Mago
      Gorra: Visera, Sol, Cabeza, Béisbol
      Pijama: Dormir, Noche, Cama, Rayas
      Bañador: Playa, Piscina, Verano, Mojado
      Bikini: Playa, Verano, Sol, Dos piezas
      Corbata: Traje, Nudo, Cuello, Oficina
      Traje: Corbata, Boda, Chaqueta, Oficina
      Cinturón: Pantalón, Hebilla, Cuero, Agujero
      Uniforme: Colegio, Policía, Igual, Trabajo
      Delantal: Cocina, Mancharse, Atar, Cocinero
      Bolso: Mano, Llave, Cartera, Hombro
      Gafas de sol: Verano, Playa, Oscuras, Moda
      Vaqueros: Azul, Pantalón, Tela, Rotos
      Sudadera: Capucha, Deporte, Algodón, Frío
      Capa: Superhéroe, Mago, Vampiro, Viento
    `),
  },
  {
    id: 'cuerpo', name: 'Cuerpo y salud', words: L(`
      Corazón: Latir, Amor, Pecho, Rojo
      Cerebro: Pensar, Cabeza, Listo, Neuronas
      Ojo: Ver, Pestañas, Gafas, Llorar
      Nariz: Oler, Estornudo, Mocos, Payaso
      Boca: Hablar, Labios, Diente, Besar
      Diente: Ratoncito Pérez, Dentista, Morder, Caries
      Oreja: Oír, Pendiente, Escuchar, Cera
      Mano: Dedos, Saludar, Guantes, Uña
      Pie: Dedos, Zapatos, Caminar, Calcetines
      Pelo: Peine, Champú, Peluquero, Rubio
      Uña: Pintar, Cortar, Dedos, Morder
      Barba: Afeitarse, Pelo, Abuelo, Papá Noel
      Esqueleto: Huesos, Halloween, Calavera, Museo
      Sangre: Rojo, Herida, Vampiro, Donar
      Fiebre: Termómetro, Calor, Gripe, Cama
      Resfriado: Mocos, Pañuelo, Estornudo, Invierno
      Tirita: Herida, Rodilla, Pegar, Niños
      Venda: Herida, Envolver, Momia, Brazo
      Termómetro: Fiebre, Grados, Axila, Temperatura
      Jarabe: Tos, Cuchara, Dulce, Farmacia
      Pastilla: Tragar, Agua, Farmacia, Dolor
      Inyección: Aguja, Vacuna, Miedo, Pinchazo
      Muletas: Pierna, Escayola, Caminar, Lesión
      Silla de ruedas: Hospital, Ayuda, Empujar, Rampa
      Dieta: Comer, Peso, Ensalada, Báscula
      Sueño: Dormir, Cama, Bostezo, Noche
      Estornudo: Nariz, Polvo, Jesús, Alergia
      Hipo: Susto, Agua, Respirar, Ruido
      Cosquillas: Reír, Pie, Axila, Pluma
      Ombligo: Barriga, Bebé, Pelusa, Agujero
    `),
  },
  {
    id: 'tecnologia', name: 'Tecnología', words: L(`
      Móvil: Llamar, Pantalla, Batería, Mensajes
      Ordenador: Teclado, Ratón, Pantalla, Trabajo
      Tele: Sofá, Mando, Canal, Serie
      Tableta: Pantalla, Táctil, Juegos, Niños
      Cámara: Fotografía, Flash, Objetivo, Vídeo
      Auriculares: Música, Orejas, Cable, Bluetooth
      Consola: Videojuego, Mando, Jugar, Pantalla
      Videojuego: Consola, Nivel, Partida, Jugar
      Internet: Wifi, Navegar, Conexión, Red
      Wifi: Contraseña, Internet, Señal, Conexión
      Correo electrónico: Bandeja, Arroba, Enviar, Trabajo
      Robot: Metal, Máquina, Futuro, Batería
      Impresora: Papel, Tinta, Atasco, Oficina
      Calculadora: Números, Sumar, Matemáticas, Examen
      Satélite: Espacio, Órbita, Señal, Antena
      Dron: Volar, Cámara, Hélice, Mando
      Reloj inteligente: Muñeca, Pasos, Notificaciones, Pantalla
      Selfi: Móvil, Cara, Palo, Sonrisa
      Cargador: Enchufe, Cable, Batería, Noche
      Enchufe: Pared, Cable, Luz, Calambre
      Bombilla: Luz, Idea, Lámpara, Encender
      Teclado: Ratón, Escribir, Ordenador, Letras
      Contraseña: Secreto, Olvidar, Candado, Letras
      Redes sociales: Likes, Seguidores, Fotos, Móvil
      Influencer: Seguidores, Redes, Vídeos, Marca
      Youtuber: Vídeos, Canal, Suscriptores, Cámara
      GPS: Mapa, Ruta, Perderse, Coche
      Telescopio: Estrella, Planeta, Lente, Noche
    `),
  },
  {
    id: 'personajes', name: 'Personajes', words: L(`
      Pirata: Tesoro, Barco, Mar, Isla
      Vampiro: Colmillos, Sangre, Noche, Ajo
      Bruja: Escoba, Hechizo, Caldero, Halloween
      Fantasma: Sábana, Miedo, Castillo, Cadenas
      Zombi: Muertos, Caminar, Cerebro, Apocalipsis
      Princesa: Castillo, Corona, Vestido, Rana
      Rey: Corona, Trono, Castillo, Reino
      Caballero: Armadura, Espada, Escudo, Dragón
      Dragón: Fuego, Alas, Castillo, Escamas
      Hada: Varita, Alas, Deseo, Bosque
      Sirena: Mar, Cola, Cantar, Escamas
      Superhéroe: Capa, Poderes, Salvar, Máscara
      Papá Noel: Navidad, Regalos, Trineo, Barba
      Ratoncito Pérez: Diente, Almohada, Moneda, Noche
      Momia: Venda, Egipto, Pirámide, Sarcófago
      Extraterrestre: Ovni, Espacio, Verde, Planeta
      Ninja: Japón, Sigilo, Espada, Negro
      Vaquero: Caballo, Sombrero, Oeste, Pistola
      Gigante: Grande, Altura, Cuento, Pisar
      Duende: Pequeño, Bosque, Navidad, Travieso
      Ogro: Verde, Pantano, Feo, Cuento
      Unicornio: Cuerno, Arcoíris, Caballo, Mágico
      Espía: Secreto, Gafas, Misión, Disfraz
      Hombre lobo: Luna llena, Aullar, Pelo, Transformarse
      Genio: Lámpara, Deseo, Botella, Azul
      Caperucita: Lobo, Abuela, Cesta, Bosque
      Cenicienta: Zapatos, Calabaza, Medianoche, Baile
      Blancanieves: Manzana, Enanitos, Espejo, Bruja
      Pinocho: Nariz, Mentira, Madera, Grillo
      Peter Pan: Volar, Campanilla, Garfio, Niños
      Robin Hood: Arco, Bosque, Ricos, Flechas
      Drácula: Vampiro, Transilvania, Colmillos, Castillo
      Frankenstein: Monstruo, Tornillo, Científico, Rayo
      Tarzán: Selva, Lianas, Mono, Grito
    `),
  },
];

const norm = w => w.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/**
 * Banco listo para jugar: Map(palabra normalizada → { w, tema, temaId, rel, hints }).
 * `hints` junta las pistas escritas y las que llegan de otras palabras que la enlazan.
 */
export function buildBank(temaIds = null) {
  const bank = new Map();
  for (const t of TEMAS) for (const e of t.words) {
    bank.set(norm(e.w), { w: e.w, tema: t.name, temaId: t.id, rel: e.rel, hints: [...e.rel] });
  }
  for (const e of bank.values()) {
    for (const r of e.rel) {
      const target = bank.get(norm(r));
      if (target && target !== e && !target.hints.some(x => norm(x) === norm(e.w))) target.hints.push(e.w);
    }
  }
  if (!temaIds) return bank;
  return new Map([...bank].filter(([, e]) => temaIds.includes(e.temaId)));
}
