import { errorSeleccion, errorTexto, soloErrores } from './reglas.js'

export function validarFiltros({ buscar = '', estado = '', idTipoCultivo = '', pagina = 1, soloPendientes = false }, tipos) {
  return soloErrores({
    buscar: errorTexto(buscar, { maximo: 80 }),
    estado: !['', 'activo', 'finalizado', 'perdido'].includes(estado) ? 'Selecciona un estado conocido.' : '',
    idTipoCultivo: idTipoCultivo !== '' ? errorSeleccion(idTipoCultivo, tipos, 'tipo de cultivo') : '',
    pagina: !Number.isSafeInteger(pagina) || pagina < 1 ? 'La página debe ser un entero mayor o igual que 1.' : '',
    soloPendientes: typeof soloPendientes !== 'boolean' ? 'El filtro de pendientes debe ser booleano.' : '',
  })
}
