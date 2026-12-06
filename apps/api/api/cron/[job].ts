import { createCronHandler } from "../../server/cron-handler.js"
import { scheduledJobs } from "../../server/scheduled-jobs.js"

export default createCronHandler(scheduledJobs)
