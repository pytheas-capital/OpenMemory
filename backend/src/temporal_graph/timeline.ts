

import { all_async } from '../core/db'
import { env } from '../core/cfg'
import { TemporalFact, TimelineEntry } from './types'

const is_pg = env.metadata_backend === 'postgres'


export const get_subject_timeline = async (
    subject: string,
    predicate?: string
): Promise<TimelineEntry[]> => {
    const conditions: string[] = []
    const params: any[] = [subject]
    let paramIndex = 1

    if (is_pg) {
        conditions.push(`subject = $${paramIndex++}`)
        if (predicate) {
            conditions.push(`predicate = $${paramIndex++}`)
            params.push(predicate)
        }
    } else {
        conditions.push('subject = ?')
        if (predicate) {
            conditions.push('predicate = ?')
            params.push(predicate)
        }
    }

    const sql = `
        SELECT subject, predicate, object, confidence, valid_from, valid_to
        FROM temporal_facts
        WHERE ${conditions.join(' AND ')}
        ORDER BY valid_from ASC
    `

    const rows = await all_async(sql, params)
    const timeline: TimelineEntry[] = []

    for (const row of rows) {
        // Creation event
        timeline.push({
            timestamp: new Date(row.valid_from),
            subject: row.subject,
            predicate: row.predicate,
            object: row.object,
            confidence: row.confidence,
            change_type: 'created'
        })

        // Invalidation event (if applicable)
        if (row.valid_to) {
            timeline.push({
                timestamp: new Date(row.valid_to),
                subject: row.subject,
                predicate: row.predicate,
                object: row.object,
                confidence: row.confidence,
                change_type: 'invalidated'
            })
        }
    }

    return timeline.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime())
}


export const get_predicate_timeline = async (
    predicate: string,
    from?: Date,
    to?: Date
): Promise<TimelineEntry[]> => {
    const conditions: string[] = []
    const params: any[] = [predicate]
    let paramIndex = 1

    if (is_pg) {
        conditions.push(`predicate = $${paramIndex++}`)
        if (from) {
            conditions.push(`valid_from >= $${paramIndex++}`)
            params.push(from.getTime())
        }
        if (to) {
            conditions.push(`valid_from <= $${paramIndex++}`)
            params.push(to.getTime())
        }
    } else {
        conditions.push('predicate = ?')
        if (from) {
            conditions.push('valid_from >= ?')
            params.push(from.getTime())
        }
        if (to) {
            conditions.push('valid_from <= ?')
            params.push(to.getTime())
        }
    }

    const sql = `
        SELECT subject, predicate, object, confidence, valid_from, valid_to
        FROM temporal_facts
        WHERE ${conditions.join(' AND ')}
        ORDER BY valid_from ASC
    `

    const rows = await all_async(sql, params)
    const timeline: TimelineEntry[] = []

    for (const row of rows) {
        timeline.push({
            timestamp: new Date(row.valid_from),
            subject: row.subject,
            predicate: row.predicate,
            object: row.object,
            confidence: row.confidence,
            change_type: 'created'
        })

        if (row.valid_to) {
            timeline.push({
                timestamp: new Date(row.valid_to),
                subject: row.subject,
                predicate: row.predicate,
                object: row.object,
                confidence: row.confidence,
                change_type: 'invalidated'
            })
        }
    }

    return timeline.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime())
}


export const get_changes_in_window = async (
    from: Date,
    to: Date,
    subject?: string
): Promise<TimelineEntry[]> => {
    const from_ts = from.getTime()
    const to_ts = to.getTime()
    const conditions: string[] = []
    const params: any[] = []
    let paramIndex = 5 // Start after the 4 timestamp parameters

    if (subject) {
        if (is_pg) {
            conditions.push(`subject = $${paramIndex++}`)
        } else {
            conditions.push('subject = ?')
        }
        params.push(subject)
    }

    const where = conditions.length > 0 ? `AND ${conditions.join(' AND ')}` : ''

    const sql = is_pg
        ? `SELECT subject, predicate, object, confidence, valid_from, valid_to
           FROM temporal_facts
           WHERE ((valid_from >= $1 AND valid_from <= $2) OR (valid_to >= $3 AND valid_to <= $4))
           ${where}
           ORDER BY valid_from ASC`
        : `SELECT subject, predicate, object, confidence, valid_from, valid_to
           FROM temporal_facts
           WHERE ((valid_from >= ? AND valid_from <= ?) OR (valid_to >= ? AND valid_to <= ?))
           ${where}
           ORDER BY valid_from ASC`

    const rows = await all_async(sql, [from_ts, to_ts, from_ts, to_ts, ...params])
    const timeline: TimelineEntry[] = []

    for (const row of rows) {
        if (row.valid_from >= from_ts && row.valid_from <= to_ts) {
            timeline.push({
                timestamp: new Date(row.valid_from),
                subject: row.subject,
                predicate: row.predicate,
                object: row.object,
                confidence: row.confidence,
                change_type: 'created'
            })
        }

        if (row.valid_to && row.valid_to >= from_ts && row.valid_to <= to_ts) {
            timeline.push({
                timestamp: new Date(row.valid_to),
                subject: row.subject,
                predicate: row.predicate,
                object: row.object,
                confidence: row.confidence,
                change_type: 'invalidated'
            })
        }
    }

    return timeline.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime())
}


export const compare_time_points = async (
    subject: string,
    time1: Date,
    time2: Date
): Promise<{
    added: TemporalFact[]
    removed: TemporalFact[]
    changed: Array<{ before: TemporalFact; after: TemporalFact }>
    unchanged: TemporalFact[]
}> => {
    const t1_ts = time1.getTime()
    const t2_ts = time2.getTime()

    // Get all facts for subject at both times
    const facts_t1 = is_pg
        ? await all_async(`
            SELECT id, subject, predicate, object, valid_from, valid_to, confidence, last_updated, metadata
            FROM temporal_facts
            WHERE subject = $1
            AND valid_from <= $2 AND (valid_to IS NULL OR valid_to >= $3)
        `, [subject, t1_ts, t1_ts])
        : await all_async(`
            SELECT id, subject, predicate, object, valid_from, valid_to, confidence, last_updated, metadata
            FROM temporal_facts
            WHERE subject = ?
            AND valid_from <= ? AND (valid_to IS NULL OR valid_to >= ?)
        `, [subject, t1_ts, t1_ts])

    const facts_t2 = is_pg
        ? await all_async(`
            SELECT id, subject, predicate, object, valid_from, valid_to, confidence, last_updated, metadata
            FROM temporal_facts
            WHERE subject = $1
            AND valid_from <= $2 AND (valid_to IS NULL OR valid_to >= $3)
        `, [subject, t2_ts, t2_ts])
        : await all_async(`
            SELECT id, subject, predicate, object, valid_from, valid_to, confidence, last_updated, metadata
            FROM temporal_facts
            WHERE subject = ?
            AND valid_from <= ? AND (valid_to IS NULL OR valid_to >= ?)
        `, [subject, t2_ts, t2_ts])

    const map_t1 = new Map<string, any>()
    const map_t2 = new Map<string, any>()

    for (const f of facts_t1) {
        map_t1.set(f.predicate, f)
    }

    for (const f of facts_t2) {
        map_t2.set(f.predicate, f)
    }

    const added: TemporalFact[] = []
    const removed: TemporalFact[] = []
    const changed: Array<{ before: TemporalFact; after: TemporalFact }> = []
    const unchanged: TemporalFact[] = []

    // Find added and changed
    for (const [pred, fact2] of map_t2) {
        const fact1 = map_t1.get(pred)
        if (!fact1) {
            added.push(row_to_fact(fact2))
        } else if (fact1.object !== fact2.object || fact1.id !== fact2.id) {
            changed.push({
                before: row_to_fact(fact1),
                after: row_to_fact(fact2)
            })
        } else {
            unchanged.push(row_to_fact(fact2))
        }
    }

    // Find removed
    for (const [pred, fact1] of map_t1) {
        if (!map_t2.has(pred)) {
            removed.push(row_to_fact(fact1))
        }
    }

    return { added, removed, changed, unchanged }
}


export const get_change_frequency = async (
    subject: string,
    predicate: string,
    window_days: number = 30
): Promise<{
    predicate: string
    total_changes: number
    avg_duration_ms: number
    change_rate_per_day: number
}> => {
    const now = Date.now()
    const window_start = now - (window_days * 86400000)

    const rows = is_pg
        ? await all_async(`
            SELECT valid_from, valid_to
            FROM temporal_facts
            WHERE subject = $1 AND predicate = $2
            AND valid_from >= $3
            ORDER BY valid_from ASC
        `, [subject, predicate, window_start])
        : await all_async(`
            SELECT valid_from, valid_to
            FROM temporal_facts
            WHERE subject = ? AND predicate = ?
            AND valid_from >= ?
            ORDER BY valid_from ASC
        `, [subject, predicate, window_start])

    const total_changes = rows.length
    let total_duration = 0
    let valid_durations = 0

    for (const row of rows) {
        if (row.valid_to) {
            total_duration += row.valid_to - row.valid_from
            valid_durations++
        }
    }

    const avg_duration_ms = valid_durations > 0 ? total_duration / valid_durations : 0
    const change_rate_per_day = total_changes / window_days

    return {
        predicate,
        total_changes,
        avg_duration_ms,
        change_rate_per_day
    }
}


export const get_volatile_facts = async (
    subject?: string,
    limit: number = 10
): Promise<Array<{
    subject: string
    predicate: string
    change_count: number
    avg_confidence: number
}>> => {
    let paramIndex = 1
    const params: any[] = []
    let where = ''

    if (subject) {
        if (is_pg) {
            where = `WHERE subject = $${paramIndex++}`
        } else {
            where = 'WHERE subject = ?'
        }
        params.push(subject)
    }

    const sql = is_pg
        ? `SELECT subject, predicate, COUNT(*) as change_count, AVG(confidence) as avg_confidence
           FROM temporal_facts
           ${where}
           GROUP BY subject, predicate
           HAVING change_count > 1
           ORDER BY change_count DESC, avg_confidence ASC
           LIMIT $${paramIndex}`
        : `SELECT subject, predicate, COUNT(*) as change_count, AVG(confidence) as avg_confidence
           FROM temporal_facts
           ${where}
           GROUP BY subject, predicate
           HAVING change_count > 1
           ORDER BY change_count DESC, avg_confidence ASC
           LIMIT ?`

    return await all_async(sql, [...params, limit])
}

// Helper function
function row_to_fact(row: any): TemporalFact {
    return {
        id: row.id,
        subject: row.subject,
        predicate: row.predicate,
        object: row.object,
        valid_from: new Date(row.valid_from),
        valid_to: row.valid_to ? new Date(row.valid_to) : null,
        confidence: row.confidence,
        last_updated: new Date(row.last_updated),
        metadata: row.metadata ? JSON.parse(row.metadata) : undefined
    }
}
