import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'

/** Lets you choose a picture and shrinks it so it can be stored with the profile. Undefined when you change your mind. */
export async function choosePicture(longest: number): Promise<string | undefined> {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 })
  const p = picked.assets?.[0]
  if (!p) return
  const scale = Math.min(1, longest / Math.max(p.width, p.height))
  const work = ImageManipulator.manipulate(p.uri)
  if (scale < 1) work.resize({ width: Math.max(1, Math.round(p.width * scale)) })
  const out = await (await work.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.84, base64: true })
  return `data:image/jpeg;base64,${out.base64}`
}
