type Plan = {
  shipped: number[]
  target: number
  sprints: number
}

export function validate(plan: Plan) {
  const { shipped, target, sprints } = plan
  if (
    !Array.isArray(shipped) ||
    shipped.length < 6 ||
    shipped.length > 100 ||
    shipped.some((n) => !Number.isInteger(n) || n < 0 || n > 10000)
  ) {
    throw new Error("Use 6–100 sprint totals of 0–10,000 whole points each.")
  }
  if (
    !Number.isInteger(target) ||
    target < 1 ||
    target > 120000 ||
    !Number.isInteger(sprints) ||
    sprints < 1 ||
    sprints > 12
  ) {
    throw new Error(
      "Use a positive whole target up to 120,000 and 1–12 sprints."
    )
  }
  return plan
}

// Sample completed sprints with replacement. A fixed seed makes a saved
// snapshot reproducible, even when another process runs the calculation.
export function forecast(plan: Plan) {
  const { shipped, target, sprints } = validate(plan)
  let seed = 42
  const trials = 10000
  const totals = []
  let metTarget = 0
  for (let trial = 0; trial < trials; trial++) {
    let total = 0
    for (let i = 0; i < sprints; i++) {
      seed = (seed * 48271) % 2147483647
      const index = Math.floor((seed / 2147483647) * shipped.length)
      total += shipped[index]
    }
    totals.push(total)
    if (total >= target) metTarget++
  }

  totals.sort((a, b) => a - b)
  // At least 80% of trials reached this many points.
  const capacityAt80Percent = totals[trials / 5]
  return { target, sprints, trials, metTarget, capacityAt80Percent }
}
