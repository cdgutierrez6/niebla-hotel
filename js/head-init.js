/**
 * head-init.js — se ejecuta SÍNCRONO en <head>, antes de pintar el body.
 * Marca <html class="js"> para que el CSS solo oculte el contenido con
 * [data-reveal] cuando el JS realmente corre. Si el JS está deshabilitado o
 * un módulo falla al cargar, la clase nunca se añade y el contenido queda
 * visible por defecto (nunca una página en blanco). Ver css/style.css.
 */
document.documentElement.classList.add('js');
