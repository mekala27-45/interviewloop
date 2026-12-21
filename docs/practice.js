import { getQuestion, scoreAnswer, nextFollowup } from "./engine.js";

// Fictional answers for practice. Each question also has a blank,
// independent personal draft. Sample edits never enter the personal log.
export const examples = {
  "sd-url-shortener": {
    title: "URL shortener",
    short: "I’d use a counter to generate a short code and store it with the URL in Postgres. Requests look up the code and redirect to the original link.",
    detailed: "At 100 million daily redirects we average about 1,160 requests per second. This is read-heavy, so I’d set a 50 ms latency target and agree on an availability budget. Encode a counter in base62 and use a unique key in Postgres as a collision check. Give temporary links an expiry. A load balancer sends reads to stateless servers. Cache popular codes in Redis and partition by code, with a replica for failover. The tradeoff is speed versus stale links. However, a counter outage is also a bottleneck for writes, so servers reserve blocks of IDs in advance."
  },
  "sd-rate-limiter": {
    title: "API rate limits",
    short: "Give each API key a request limit and use a token bucket so that clients can occasionally burst above the average.",
    detailed: "For fairness, each API key gets a limit of 10 requests per second and a burst of 30. A token bucket lets unused capacity carry over across a time window. In Redis a Lua script updates the token counter and refill timestamp in one atomic operation to prevent a race condition. I’d watch p99 latency. The tradeoff is accuracy versus uptime. On a store outage, I’d fail closed for expensive writes. However, cached reads could fall back to a smaller local allowance."
  },
  "ml-churn-model": {
    title: "Subscriber churn",
    short: "The label is cancellation in the next month. I’d use product usage to identify subscribers who might benefit from a retention offer.",
    detailed: "Label cancellation within 30 days of each snapshot. Retention offers have a cost, so the team can contact only 500 accounts each week. Build each usage feature as of the snapshot and audit joins for leakage. Keep a time split for testing. With class imbalance, compare PR AUC and precision at 500 against a simple inactivity rule. Batch scoring runs weekly. Set a threshold to fit capacity and track feature drift. Retrain if precision falls on mature labels. However, measure the intervention itself with a randomized holdout."
  },
  "ml-recommendation": {
    title: "Video recommendations",
    short: "I’d use watch time as the objective and show a diverse set of popular videos to cold start users.",
    detailed: "My objective is satisfied watch time. For cold start I’d use recent popular videos, then run an A/B test against that baseline. Retrieval uses a nearest neighbor index of video embeddings. Check recall at 200 before ranking the shortlist. Include topic affinity as a feature, with freshness and diversity constraints on the top 10. Offline metrics carry exposure bias. However, an online experiment can track watch time per user with skips as a guardrail."
  },
  "de-daily-pipeline": {
    title: "Daily sales pipeline",
    short: "Load each file into a staging table, check for duplicates and run a SQL query that groups sales by day.",
    detailed: "Validate the file schema before each incremental load. Reopen the affected partition for late data. Check for duplicate keys and null prices, then reconcile the row count and sales totals to the file. A failed validation triggers an alert before publication. A SQL merge on order and line ID makes a rerun idempotent. Advance the checkpoint only after commit. Keep the fact table at line item grain and join slowly changing customer dimensions as of the sale. A 7 day backfill should reproduce the same totals across all 7 partitions."
  },
  "de-streaming": {
    title: "Streaming clicks",
    short: "I’d send clicks through Kafka, count them in one minute windows and refresh a dashboard from those counts.",
    detailed: "Partition Kafka events by user for ordering and use a schema registry. At least once delivery means the Flink job needs deduplication state. Use a 60 second window and a watermark to accept late events for 2 minutes. Write versioned aggregation results to ClickHouse for low latency OLAP queries with 30 day retention. Track lag and backpressure. For replay, restore offsets and state together, and send malformed events to a dead letter topic."
  },
  "beh-conflict": {
    title: "Technical disagreement",
    short: "My team disagreed about adding a cache before launch. I suggested a benchmark so we could decide together.",
    detailed: "Before a project launch, our team faced a decision about caching a customer search page. I asked a teammate to explain the risk of stale prices. I built a prototype and we agreed on a compromise that cached only product IDs. The benchmark showed a 25 percent reduction in median load time. We shipped to 10 percent of traffic first and confirmed the result. However, feedback showed a gap in our rollback plan. I learned to test rollback too and have included it in every trial since then."
  },
  "beh-failure": {
    title: "A missed goal",
    short: "Our project missed its deadline. I underestimated how much time the migration would take and the team had to reschedule.",
    detailed: "Our team set a goal to migrate 40 customer reports before quarter end. I underestimated the time to validate each report. When we missed the project deadline, I took responsibility and told customers the impact was a delay of 3 days. The root cause was a missing timezone test in my SQL checks. We fixed the query and recovered the backlog. I learned to test boundary dates. Since then I have added them to our checklist. On a later project that caught a month end error before release."
  }
};

export function practice() {
  const drafts = new Map();
  const log = [];

  function draft(id, mode) {
    const key = id + "/" + mode;
    if (!drafts.has(key)) {
      const text = mode === "personal" ? "" : examples[id][mode];
      drafts.set(key, { text, history: [], last: null });
    }
    return drafts.get(key);
  }

  function review(id, mode) {
    const current = draft(id, mode);
    const text = current.text.trim();
    if (!text) return null;
    if (text === current.last?.text) return current.last;
    const question = getQuestion(id);
    const score = scoreAnswer(question, text);
    const follow = nextFollowup(question, score, current.history);
    if (follow) current.history.push(follow);
    const previous = current.last?.score;
    current.last = { text, score, follow, previous };
    if (mode === "personal") log.push({ id, overall: score.overall });
    return current.last;
  }

  return { draft, review, log };
}
