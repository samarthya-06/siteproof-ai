/* global AudioWorkletProcessor, registerProcessor */
class VoiceRecorder extends AudioWorkletProcessor {
  constructor({processorOptions}) {
    super()
    this.samples = new Int16Array(processorOptions.maxSamples)
    this.used = 0
    this.port.onmessage = () => this.finish()
  }

  finish() {
    if (!this.samples) return
    const samples = this.samples.slice(0, this.used)
    this.samples = null
    this.port.postMessage(samples, [samples.buffer])
  }

  process(inputs) {
    if (!this.samples) return false
    const channel = inputs[0]?.[0]
    if (channel) {
      for (const value of channel) {
        this.samples[this.used++] = Math.round(Math.max(-1, Math.min(1, value)) * (value < 0 ? 32768 : 32767))
        if (this.used === this.samples.length) {
          this.finish()
          return false
        }
      }
    }
    return true
  }
}

registerProcessor('siteproof-voice', VoiceRecorder)
