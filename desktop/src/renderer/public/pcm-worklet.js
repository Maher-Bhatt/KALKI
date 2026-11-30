/* Hands raw microphone samples to the page in small batches, and their loudness. */
class PcmTap extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0]
    if (channel && channel.length) {
      const copy = new Float32Array(channel)
      let sum = 0
      for (let i = 0; i < copy.length; i++) sum += copy[i] * copy[i]
      this.port.postMessage({ samples: copy, rms: Math.sqrt(sum / copy.length) }, [copy.buffer])
    }
    return true
  }
}
registerProcessor('pcm-tap', PcmTap)
