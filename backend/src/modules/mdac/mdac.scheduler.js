// All reminder entry points share the durable worker's distributed locks.
function startMdacScheduler() { return require('../communications/events').startWorkers(); }
module.exports = { startMdacScheduler };
