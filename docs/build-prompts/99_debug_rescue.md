# Rescue prompt — paste when stuck

Stop making changes. We've tried fixing this more than twice.

1. Restate the exact symptom and the expected behaviour.
2. List every hypothesis, ranked by likelihood, with the evidence for/against each.
3. Add targeted logging / a minimal reproduction to test the top hypothesis. Run it. Show me the real output.
4. Only then propose the smallest fix, explain why it addresses the root cause, implement it, and add a regression test.
   If the root cause is in a library, read its installed source rather than guessing its API.
