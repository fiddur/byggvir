const MAX_SIDE = 2400
const form = document.querySelector('form')
const input = form.querySelector('input')
const button = form.querySelector('button')

const shrunk = async (file) => {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const ratio = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * ratio)
  canvas.height = Math.round(bitmap.height * ratio)
  const drawing = canvas.getContext('2d')
  drawing.fillStyle = '#ffffff'
  drawing.fillRect(0, 0, canvas.width, canvas.height)
  drawing.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9))

  return new File([blob], 'picture.jpg', { type: 'image/jpeg' })
}

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  button.disabled = true
  button.textContent = button.dataset.busy

  const file = input.files[0]
  const picked = new DataTransfer()
  picked.items.add(await shrunk(file).catch(() => file))
  input.files = picked.files
  form.submit()
})

window.addEventListener('pageshow', (event) => {
  if (event.persisted) window.location.reload()
})
