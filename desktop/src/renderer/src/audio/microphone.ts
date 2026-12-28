export async function openMicStream(wantDevice: string, sampleRate?: number, active = () => true): Promise<MediaStream> {
  const baseConstraints: MediaTrackConstraints = {
    channelCount: 1,
    ...(sampleRate ? { sampleRate } : {}),
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  }
  if (!wantDevice) {
    return await navigator.mediaDevices.getUserMedia({ audio: baseConstraints })
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { ...baseConstraints, deviceId: { exact: wantDevice } },
    })
  } catch (err) {
    const name = (err as DOMException)?.name
    if (!active() || name === 'NotAllowedError' || name === 'SecurityError') throw err
    return await navigator.mediaDevices.getUserMedia({ audio: baseConstraints })
  }
}

export function micError(error: unknown): string {
  const dom = error as DOMException
  const name = dom?.name
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return "KALKI isn't allowed to use the microphone. Allow microphone access for desktop apps in privacy settings."
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'No microphone was found.'
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Microphone is busy in another app or disabled in sound settings.'
  }
  return dom?.message ? `The microphone couldn't start (${dom.message}).` : "The microphone couldn't start."
}
