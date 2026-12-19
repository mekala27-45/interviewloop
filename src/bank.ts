// Built in question bank.
// Each question carries its own rubric. Signals are evidence phrases a
// strong answer tends to contain. They are a starting point for
// practice, not a definition of correctness, and the README says so.
import type { Question, RubricCriterion } from "./models.ts";

function c(name: string, description: string, weight: number, signals: string[]): RubricCriterion {
  return { name, description, weight, signals };
}

export const QUESTIONS: Question[] = [
  {
    id: "sd-url-shortener",
    category: "system-design",
    prompt: "Design a URL shortener that serves 100 million redirects per day.",
    criteria: [
      c("requirements", "Clarifies scale, latency, and read write ratio", 1.0,
        ["read heavy|read-heavy", "latency", "availability", "100 million|requests per second|qps"]),
      c("data-model", "Key generation and storage choice", 1.2,
        ["base62|hash", "key value|key-value|dynamodb|postgres", "collision", "expiry|ttl"]),
      c("scaling", "Caching and horizontal scaling", 1.2,
        ["cache|redis|cdn", "load balancer", "sharding|partition", "replica|replication"]),
      c("tradeoffs", "Names tradeoffs and failure modes", 1.0,
        ["tradeoff|trade-off", "however", "bottleneck", "failure|failover"]),
    ],
    followups: {
      requirements: "Before the design, what scale and latency targets are you assuming, and how does the read write ratio change your choices?",
      "data-model": "How do you generate short keys, and what happens when two URLs map to the same key?",
      scaling: "Redirects are read heavy. Where does caching help, and what breaks first at ten times the traffic?",
      tradeoffs: "What is the main tradeoff in your storage choice, and which failure mode worries you most?",
    },
  },
  {
    id: "sd-rate-limiter",
    category: "system-design",
    prompt: "Design a rate limiter for a public API used by thousands of clients.",
    criteria: [
      c("requirements", "Limits, fairness, and client identity", 1.0,
        ["per client|per user|api key", "fairness|fair", "burst", "limit"]),
      c("algorithm", "Algorithm choice with reasoning", 1.2,
        ["token bucket|leaky bucket|sliding window|fixed window", "window", "counter", "refill|reset"]),
      c("distributed-state", "Shared state across servers", 1.2,
        ["redis|shared store", "atomic|lua|increment", "race condition", "latency"]),
      c("tradeoffs", "Failure behavior and tradeoffs", 1.0,
        ["tradeoff|trade-off", "fail open|fail closed", "however", "accuracy"]),
    ],
    followups: {
      requirements: "Who is limited, per what identity, and should short bursts be allowed?",
      algorithm: "Which algorithm did you pick, and how does it behave at the window boundary?",
      "distributed-state": "With many API servers, where does the counter live and how do you avoid race conditions?",
      tradeoffs: "If the counter store is down, do you fail open or fail closed, and why?",
    },
  },
  {
    id: "ml-churn-model",
    category: "machine-learning",
    prompt: "Build a model to predict which subscribers will churn next month.",
    criteria: [
      c("problem-framing", "Label, horizon, and business decision", 1.0,
        ["label|target", "30 days|next month|horizon", "retention|intervention", "cost"]),
      c("features", "Features and leakage control", 1.2,
        ["feature", "leakage", "point in time|as of", "usage|engagement"]),
      c("evaluation", "Validation and metrics for imbalance", 1.2,
        ["precision|recall", "auc|pr curve", "time split|temporal split|cross validation", "imbalance|class weight"]),
      c("deployment", "Serving, monitoring, and drift", 1.0,
        ["monitoring|drift", "threshold", "batch|real time|serving", "retrain"]),
    ],
    followups: {
      "problem-framing": "How exactly is the churn label defined, and what action does a high score trigger?",
      features: "Which features matter most, and how do you stop future information leaking into training?",
      evaluation: "Churn is rare. Which metric do you optimize, and how do you split train and test in time?",
      deployment: "After launch, how do you notice drift and decide when to retrain?",
    },
  },
  {
    id: "ml-recommendation",
    category: "machine-learning",
    prompt: "Design a recommendation system for a video platform homepage.",
    criteria: [
      c("problem-framing", "Objective and success metric", 1.0,
        ["click|watch time|engagement", "objective", "experiment|a/b test", "cold start"]),
      c("candidate-generation", "Retrieval stage at scale", 1.2,
        ["candidate generation|retrieval", "embedding", "nearest neighbor|ann|faiss", "recall"]),
      c("ranking", "Ranking model and features", 1.2,
        ["ranking", "feature", "diversity", "freshness|recency"]),
      c("evaluation", "Offline and online evaluation, feedback loops", 1.0,
        ["offline|online", "bias|feedback loop", "metric", "guardrail"]),
    ],
    followups: {
      "problem-framing": "What are you optimizing, watch time or clicks, and how would an experiment prove it?",
      "candidate-generation": "The catalog has millions of videos. How do you narrow to candidates fast enough?",
      ranking: "What does the ranking model see, and how do you keep results diverse and fresh?",
      evaluation: "How do offline metrics mislead here, and what feedback loop do you watch?",
    },
  },
  {
    id: "de-daily-pipeline",
    category: "data-engineering",
    prompt: "Build a daily pipeline that loads sales data from files into a warehouse for reporting.",
    criteria: [
      c("ingestion", "Ingestion, schema, and late data", 1.0,
        ["schema", "late data|late arriving", "partition", "incremental|full load"]),
      c("quality", "Data quality checks", 1.2,
        ["data quality|validation", "null|duplicate", "reconciliation|row count", "alert"]),
      c("idempotency", "Reruns and idempotency", 1.2,
        ["idempotent|idempotency", "rerun|backfill", "dedupe|deduplication|merge", "checkpoint|watermark"]),
      c("modeling", "Warehouse modeling for reporting", 1.0,
        ["fact|dimension|star schema", "grain", "slowly changing|scd", "dbt|sql"]),
    ],
    followups: {
      ingestion: "Files arrive late and schemas drift. How does ingestion handle both?",
      quality: "What checks run before reporting sees the data, and who gets alerted?",
      idempotency: "The job fails halfway and reruns. How do you avoid double counting?",
      modeling: "What grain is your fact table, and how do dimension changes get tracked?",
    },
  },
  {
    id: "de-streaming",
    category: "data-engineering",
    prompt: "Design a streaming pipeline for click events with near real time dashboards.",
    criteria: [
      c("ingestion", "Event capture and delivery semantics", 1.0,
        ["kafka|kinesis|pub/sub", "at least once|exactly once", "schema registry|avro|protobuf", "ordering"]),
      c("processing", "Stream processing and windows", 1.2,
        ["window|watermark", "late events", "state|stateful", "flink|spark streaming|beam"]),
      c("storage", "Serving layer for dashboards", 1.0,
        ["olap|clickhouse|druid|pinot", "aggregation|pre aggregate", "latency", "retention"]),
      c("reliability", "Backpressure, replay, and monitoring", 1.0,
        ["backpressure", "replay|offset", "monitoring|lag", "dead letter|dlq"]),
    ],
    followups: {
      ingestion: "What delivery guarantee do you need, and what does ordering cost you?",
      processing: "Events arrive late. How do windows and watermarks handle them?",
      storage: "Where do dashboard queries run, and how fresh is fresh enough?",
      reliability: "A consumer falls behind. How do backpressure and replay work?",
    },
  },
  {
    id: "beh-conflict",
    category: "behavioral",
    prompt: "Tell me about a time you disagreed with a teammate on a technical decision.",
    criteria: [
      c("situation", "Concrete situation and stakes", 1.0,
        ["project|deadline|launch", "team", "decision", "stakeholder|customer|user"]),
      c("action", "Your specific actions, not the team in general", 1.2,
        ["i proposed|i suggested|i built|i wrote|i ran", "prototype|experiment|data|benchmark", "listened|asked", "compromise|agreed"]),
      c("result", "Quantified result", 1.2,
        ["result|outcome", "percent|%|reduced|improved|saved", "shipped|launched|delivered", "learned"]),
      c("reflection", "Reflection and what changed", 1.0,
        ["learned|lesson", "next time|since then", "however", "feedback"]),
    ],
    followups: {
      situation: "Set the scene. What was at stake and who was involved?",
      action: "What did you personally do to move the decision forward?",
      result: "How did it end, and can you put a number on the outcome?",
      reflection: "What would you do differently next time?",
    },
  },
  {
    id: "beh-failure",
    category: "behavioral",
    prompt: "Describe a project that failed or missed its goal. What happened?",
    criteria: [
      c("situation", "Concrete situation and goal", 1.0,
        ["goal|target|deadline", "project", "team", "customer|user|stakeholder"]),
      c("ownership", "Ownership without blame shifting", 1.2,
        ["my mistake|i underestimated|i missed|i assumed", "responsibility|ownership", "root cause", "communicated|escalated|told"]),
      c("result", "Impact stated plainly with numbers", 1.0,
        ["delay|missed|dropped|percent|%", "impact", "recovered|fixed|rolled back", "weeks|days"]),
      c("reflection", "Lesson applied later", 1.2,
        ["learned|lesson", "since then|next time|changed", "checklist|process|test", "example|later project"]),
    ],
    followups: {
      situation: "What was the goal, and how far short did the project land?",
      ownership: "Which part of the failure was yours?",
      result: "What was the concrete impact, in time or numbers?",
      reflection: "Show me where that lesson changed a later project.",
    },
  },
];

export const CATEGORIES: string[] = [...new Set(QUESTIONS.map((q) => q.category))].sort();

export function questionsFor(category: string): Question[] {
  if (category === "all") return [...QUESTIONS];
  const found = QUESTIONS.filter((q) => q.category === category);
  if (found.length === 0) {
    throw new Error(`unknown category ${category}, choose from ${CATEGORIES.join(", ")} or all`);
  }
  return found;
}

export function getQuestion(questionId: string): Question {
  const found = QUESTIONS.find((q) => q.id === questionId);
  if (!found) throw new Error(`unknown question ${questionId}`);
  return found;
}
