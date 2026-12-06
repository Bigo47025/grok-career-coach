Rewrite each resume bullet below so it speaks to this JOB POST.

Rules:
- Keep the same facts. Do not add numbers, tools, scope or results that the original bullet does not contain.
- Do not upgrade ownership or audience. "Helped" stays short of "led", and "responsible for" stays short of "owned". If the bullet says the work was for a group, do not say the person presented to, advised, or trained that group unless the resume says so.
- Lead with a strong verb, keep it under 30 words, and mirror the job post's wording where it is honestly true.
- If a bullet is already strong or irrelevant to this job, keep it close to the original and say why in `note`.
- If the bullet would be stronger with a metric the resume does not give, put "[add a number]" where it belongs instead of guessing.
- Return one item per input bullet, with the same `id`, in the same order. `keywords_used` lists the job-post phrases you mirrored.
- Set `changed_facts` to false. If you could not avoid changing a fact, set it to true and explain in `note`.

Return only JSON that matches the schema.

JOB POST:
<<<
{{job}}
>>>

BULLETS (id: text):
<<<
{{bullets}}
>>>

FULL RESUME FOR CONTEXT:
<<<
{{resume}}
>>>
