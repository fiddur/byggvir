const MAX_SIDE = 2400

export const shrunk = async (file: File): Promise<Blob> => {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const ratio = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * ratio)
    canvas.height = Math.round(bitmap.height * ratio)
    const drawing = canvas.getContext('2d')
    if (drawing !== null) {
      drawing.fillStyle = '#ffffff'
      drawing.fillRect(0, 0, canvas.width, canvas.height)
      drawing.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    }
    bitmap.close()

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9))

    return blob ?? file
  } catch {
    return file
  }
}
