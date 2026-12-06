// One queue for every ModuleMount instance: mount/unmount calls run strictly in
// order, so on a scene switch the outgoing module finishes unmount() before the
// incoming one mounts. Vue fires the old `unmounted` hook before the new
// `mounted` hook, but awaits neither.
let queue: Promise<void> = Promise.resolve()

export function enqueueLifecycle(step: () => Promise<void>): Promise<void> {
  queue = queue.then(step).catch((err) => {
    console.error('[ModuleMount]', err)
  })
  return queue
}

/** Resolves once every queued mount/unmount has finished. */
export function moduleLifecycleIdle(): Promise<void> {
  return queue
}
