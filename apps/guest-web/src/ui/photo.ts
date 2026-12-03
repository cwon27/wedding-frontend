/**
 * 업로드 전에 휴대폰에서 사진을 줄인다 (폰 사진 5~10MB → 수백 KB).
 * 서버 전송 시간과 이미지 생성 API 비용이 줄어든다. 회전 정보(EXIF)도 반영한다.
 */
export async function shrinkPhoto(file: File, maxSide = 1024): Promise<Blob> {
  // 확장자(.jpg / .jpeg / .png / .heic …)와 상관없이 브라우저가 열 수 있는 사진이면 JPEG 로 바꿔 보낸다.
  // 못 여는 형식(일부 기기의 HEIC 등)은 여기서 실패한다 → 어떻게 해야 하는지 알려 준다
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new PhotoError('이 사진은 열 수 없어요. JPG 나 PNG 사진으로 골라 주세요.')
  })
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new PhotoError('사진을 변환하지 못했어요. 다른 사진으로 골라 주세요.'))), 'image/jpeg', 0.85),
  )
}

/** 사진을 열거나 바꾸지 못했을 때. message 를 하객에게 그대로 보여 준다 */
export class PhotoError extends Error {}
