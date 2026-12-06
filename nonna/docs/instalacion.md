# Instalar Nonna en la PC del local

Guía para quien instala el programa. Requiere Windows 10 u 11 de 64 bits.

## Instalar

1. Copiar `nonna-setup-1.0.0.exe` a la PC (pendrive o descarga).
2. Hacer doble clic. Se instala solo, para el usuario actual, en `%LOCALAPPDATA%\Programs`. No pide permisos de administrador.
3. Al terminar se abre Nonna y queda un acceso directo en el Escritorio y en el menú Inicio.

## Aviso de SmartScreen

La primera vez Windows puede mostrar **"Windows protegió su PC"**. Es lo esperado: el instalador no está firmado digitalmente.

1. Tocar `Más información`.
2. Tocar `Ejecutar de todas formas`.

## Configurar la nube

La nube es opcional: Nonna vende y cierra caja sin internet. Para subir las ventas al tablero del dueño:

1. Abrir `Ajustes` → `Nube`.
2. Cargar la dirección del proyecto, la clave pública y el email y la contraseña de la cuenta técnica (ver `puesta-en-marcha.md`).
3. Tocar `Sincronizar ahora` y comprobar que el indicador de última sincronización muestra la hora actual.

## Copias de seguridad

Nonna hace una copia por día en `%APPDATA%\Nonna\backups` (guarda las últimas 30). También se puede hacer una a mano en `Ajustes`.

Una vez por semana, copiar el archivo más nuevo (`nonna-AAAA-MM-DD.db`) a un pendrive.

## Reinstalar una versión nueva

1. Cerrar Nonna.
2. Ejecutar el instalador nuevo encima del anterior.
3. Los datos en `%APPDATA%\Nonna` se conservan: ventas, menú y copias.
