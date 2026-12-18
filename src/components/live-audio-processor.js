class LiveFilterProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();

    const processorOptions = options.processorOptions || {};

    this.b = processorOptions.numerator || [];
    this.a = processorOptions.denominator || [];

    this.states = [];

    this.port.onmessage = (event) => {
      const { numerator, denominator } = event.data;

      if (
        !Array.isArray(numerator) ||
        !Array.isArray(denominator) ||
        numerator.length === 0 ||
        denominator.length === 0
      ) {
        return;
      }

      this.b = numerator;
      this.a = denominator;

      this.resetStates();
    };

    this.resetStates();
  }

  resetStates() {
    const order = Math.max(this.b.length, this.a.length) - 1;

    this.states = Array.from({ length: 2 }, () =>
      Array(Math.max(0, order)).fill(0),
    );
  }

  process(inputs, outputs) {
    const input = inputs[0];
    const output = outputs[0];

    if (!output) return true;

    const a0 = this.a[0];

    if (!input || !this.b.length || !this.a.length || !a0) {
      output.forEach((channel) => channel.fill(0));
      return true;
    }

    for (let channel = 0; channel < output.length; channel++) {
      const inputChannel = input[channel];
      const outputChannel = output[channel];
      const state = this.states[channel] || [];

      if (!inputChannel) {
        outputChannel.fill(0);
        continue;
      }

      for (let i = 0; i < inputChannel.length; i++) {
        const x = inputChannel[i];

        const y = (this.b[0] / a0) * x + (state[0] || 0);

        for (let j = 0; j < state.length; j++) {
          state[j] =
            ((this.b[j + 1] || 0) / a0) * x -
            ((this.a[j + 1] || 0) / a0) * y +
            (state[j + 1] || 0);
        }

        outputChannel[i] = Number.isFinite(y) ? y : 0;
      }
    }

    return true;
  }
}

registerProcessor("live-filter-processor", LiveFilterProcessor);
