export const MAX_ENTRADA_FOTO = 5 * 1024 * 1024
export const MAX_SALIDA_FOTO = 1024 * 1024

export async function leerFotografia(archivo) {
  if (!archivo || !['image/jpeg', 'image/png'].includes(archivo.type)) throw new Error('Solo se aceptan imágenes JPG o PNG.')
  if (!archivo.size || archivo.size > MAX_ENTRADA_FOTO) throw new Error('Cada imagen debe pesar más de 0 y hasta 5 MiB.')
  const bytes = new Uint8Array(await archivo.slice(0, 12).arrayBuffer())
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
  if ((archivo.type === 'image/png' && !png) || (archivo.type === 'image/jpeg' && !jpeg)) throw new Error('El contenido no coincide con el formato JPG/PNG declarado.')
  let resultado
  try {
    if (typeof createImageBitmap === 'function') {
      const imagen = await createImageBitmap(archivo)
      resultado = { imagen, ancho: imagen.width, alto: imagen.height, liberar: () => imagen.close() }
    } else {
      resultado = await new Promise((resolve, reject) => {
        const url = URL.createObjectURL(archivo)
        const imagen = new Image()
        imagen.onload = () => resolve({ imagen, ancho: imagen.naturalWidth, alto: imagen.naturalHeight, liberar: () => URL.revokeObjectURL(url) })
        imagen.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Imagen corrupta.')) }
        imagen.src = url
      })
    }
    if (!resultado.ancho || !resultado.alto) { resultado.liberar(); throw new Error('Imagen vacía.') }
    return resultado
  } catch {
    throw new Error('No se pudo decodificar la imagen. Elige un JPG o PNG válido.')
  }
}

export async function validarFotografia(archivo) {
  const imagen = await leerFotografia(archivo)
  imagen.liberar()
}
