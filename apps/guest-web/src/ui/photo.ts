/**
 * 업로드 전에 휴대폰에서 사진을 줄인다 (폰 사진 5~10MB → 수백 KB).
 * 서버 전송 시간과 이미지 생성 API 비용이 줄어든다. 회전 정보(EXIF)도 반영한다.
 */
export async function shrinkPhoto(file: File, maxSide = 1024): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('사진을 변환하지 못했어요'))), 'image/jpeg', 0.85),
  )
}
