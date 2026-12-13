// Outstanding instalments of an accepted quote q. $1 is the clinic and
// $2 the reporting date. Payments and reversals stay with their quote.
export const dueOnDate = `greatest(0,
  coalesce((SELECT sum((s->>'amount')::bigint) FROM jsonb_array_elements(q.schedule) s WHERE (s->>'date')::date<=$2),0)
  -coalesce((SELECT sum(r.amount) FROM receipts r WHERE r.clinic_id=$1 AND r.quote_id=q.id),0)
)`
