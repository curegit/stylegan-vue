// Only an active request has a deadline. Waiting behind another generation does not consume it.
export function createModelQueue() {
  let tail = Promise.resolve();

  return function request<T>(task: (signal: AbortSignal) => Promise<T>, timeoutMs: number, serial = true, session?: AbortSignal): Promise<T> {
    async function execute() {
      session?.throwIfAborted();
      const deadline = AbortSignal.timeout(timeoutMs);
      const signal = session ? AbortSignal.any([session, deadline]) : deadline;
      const result = await task(signal);
      // The SDK can return an error result instead of rejecting an aborted fetch.
      signal.throwIfAborted();
      return result;
    }

    const result = serial ? tail.then(execute) : execute();
    const settled = result.then(
      () => undefined,
      () => undefined,
    );
    tail = serial ? settled : Promise.all([tail, settled]).then(() => undefined);
    return result;
  };
}
