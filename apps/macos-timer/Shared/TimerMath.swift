import Foundation

/// apps/api/src/lib/timer.ts `timerSeconds`와 같은 계산.
enum TimerMath {
    static func seconds(timerStartedAt: Date?, accumulatedSeconds: Int, actualMins: Int?, now: Date) -> Int {
        if let started = timerStartedAt {
            let elapsed = Int((now.timeIntervalSince(started)).rounded())
            return accumulatedSeconds + max(0, elapsed)
        }
        let mins = actualMins ?? 0
        let ceilMins = Int((Double(accumulatedSeconds) / 60).rounded(.up))
        return accumulatedSeconds > 0 && ceilMins == mins ? accumulatedSeconds : mins * 60
    }

    /// 1:05:09 또는 05:09
    static func format(_ total: Int) -> String {
        let t = max(0, total)
        let h = t / 3600, m = (t % 3600) / 60, s = t % 60
        return h > 0 ? String(format: "%d:%02d:%02d", h, m, s) : String(format: "%02d:%02d", m, s)
    }
}
