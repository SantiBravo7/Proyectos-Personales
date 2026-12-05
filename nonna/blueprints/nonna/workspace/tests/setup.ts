// Zona horaria fija para las pruebas unitarias: la fecha comercial se calcula con la hora local
// del equipo, y el resultado debe ser el mismo en cualquier máquina que corra las pruebas.
process.env.TZ = "America/Argentina/Buenos_Aires";
