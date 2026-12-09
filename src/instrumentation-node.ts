let backupRegistrationStarted = false;

export async function registerNodeDbBackups() {
  if (backupRegistrationStarted) return;
  backupRegistrationStarted = true;

  if (process.env.NEXT_PHASE !== "phase-production-build") {
    const { getDb } = await import("./lib/db/client");
    const { deliverDueReviews, recoverReviewDeliveries } = await import("./lib/services/review-delivery-service");
    const { publishDuePosts, deliverAssistantReplies } = await import("./lib/services/page-marketing-service");
    let running = false;
    const timer = setInterval(async () => {
      if (running) return;
      running = true;
      try {
        const db = getDb();
        recoverReviewDeliveries(db);
        await Promise.all([deliverDueReviews(db), publishDuePosts(db), deliverAssistantReplies(db)]);
      } catch (error) {
        console.error("Lỗi xử lý yêu cầu đánh giá", error instanceof Error ? error.name : "Error");
      } finally {
        running = false;
      }
    }, 30_000);
    timer.unref();

    let calendarRunning = false;
    const calendarTimer = setInterval(async () => {
      if (calendarRunning) return;
      calendarRunning = true;
      try {
        const { googleCalendarConnections } = await import("./lib/db/schema");
        const { eq } = await import("drizzle-orm");
        const { getGoogleCalendarConfig } = await import("./lib/services/google-calendar-service");
        const { runGoogleCalendarSync } = await import("./lib/services/google-calendar-sync-service");
        if (getGoogleCalendarConfig()) {
          const db = getDb();
          const tenants = db
            .select({ tenantId: googleCalendarConnections.tenantId })
            .from(googleCalendarConnections)
            .where(eq(googleCalendarConnections.canWrite, true))
            .all();
          for (const { tenantId } of tenants) {
            try {
              await runGoogleCalendarSync(db, tenantId);
            } catch {
              /* one tenant never blocks the others */
            }
          }
        }
      } catch (error) {
        console.error("Lỗi đồng bộ Google Calendar", error instanceof Error ? error.name : "Error");
      } finally {
        calendarRunning = false;
      }
    }, 60_000);
    calendarTimer.unref();
  }
  const { getR2Config } = await import("./lib/storage/r2-storage");
  if (!getR2Config()) return;

  const { resolveDbFilename } = await import("./lib/db/client");
  const { watchDbBackups } = await import("./lib/db/r2-backup");
  watchDbBackups(resolveDbFilename());
}
