import {
  STAKE_DETAIL_MAX_CHARS,
  type StakeIntakeAssessment,
  type StakeIntakePlan,
} from '../lib/stakeIntake';

/**
 * Batch 18C — structured per-field stake intake.
 *
 * One labelled input per niche stake slot, each saying what a good
 * answer looks like before the buyer types. Answers are the
 * buyer's own words, assessed live by assessStakeIntake; vague
 * answers stay non-binding and disclosed, placeholder and
 * topic-copied parts are withheld from the sent detail, and the
 * composed preview below is exactly what the generation payload
 * carries. Plain form, no decorative treatment: status is carried
 * by words, never by colour alone.
 */
export function StakeIntakeFields(props: {
  plan: StakeIntakePlan;
  assessment: StakeIntakeAssessment;
  answers: Record<string, string | undefined>;
  onAnswerChange: (key: string, value: string) => void;
  extraDetail: string;
  onExtraDetailChange: (value: string) => void;
  /**
   * Batch 19C: Studio and Full Auto render these fields on the
   * same page; ids must not collide (label/aria wiring).
   */
  idPrefix?: string;
}) {
  const { plan, assessment, answers, onAnswerChange } = props;
  const fieldState = new Map(
    assessment.fieldAssessments.map((f) => [f.key, f]),
  );
  const anyTyped =
    plan.fields.some((f) => (answers[f.key] ?? '').trim()) ||
    props.extraDetail.trim().length > 0;
  const statusLine = !anyTyped
    ? 'Skip this and the script leaves placeholders for you — ProofCut never invents your story, and the hook stays non-binding until you add the detail above.'
    : assessment.bindingReady
      ? 'Ready: your detail binds the opening hook. Nothing was copied from the topic or invented.'
      : 'Not binding yet: generation can still proceed, but the hook will stay generic or use the hook-card fallback until the missing part above is specific.';

  return (
    <div className="mt-2">
      <p className="text-[11px] font-mono text-[#4E5570]">
        Your stake detail (optional — this is what makes it yours)
      </p>
      <p className="text-[11px] font-mono text-[#4E5570] mt-1">
        Fields for: {plan.niche ?? 'no recognised niche yet'}.
      </p>
      <p className="text-[11px] font-mono text-[#4E5570] mt-1">
        {plan.instruction}
      </p>
      {plan.fields.map((field) => {
        const state = fieldState.get(field.key);
        const inputId = `${props.idPrefix ?? ''}stake-field-${field.key}`;
        const hintId = `${inputId}-hint`;
        const noteId = `${inputId}-note`;
        return (
          <div key={field.key} className="mt-2">
            <label
              htmlFor={inputId}
              className="text-[11px] font-mono text-[#2B3049]"
            >
              {field.label}
              {field.requiredForBinding
                ? ' (needed for a binding hook)'
                : ' (optional)'}
            </label>
            <p id={hintId} className="text-[11px] font-mono text-[#4E5570]">
              {field.prompt} {field.goodAnswerLooksLike} Shape:{' '}
              {field.placeholderShape}
            </p>
            <input
              id={inputId}
              value={answers[field.key] ?? ''}
              onChange={(e) => onAnswerChange(field.key, e.target.value)}
              aria-describedby={`${hintId} ${noteId}`}
              autoComplete="off"
              maxLength={240}
              className="mt-1 w-full px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] font-mono text-[11px]"
            />
            {state && (
              <p id={noteId} className="text-[11px] font-mono text-[#4E5570] mt-0.5">
                {state.note}
              </p>
            )}
          </div>
        );
      })}
      <div className="mt-2">
        <label
          htmlFor={`${props.idPrefix ?? ''}buyer-detail-extra`}
          className="text-[11px] font-mono text-[#2B3049]"
        >
          Anything else only you could supply (optional)
        </label>
        <input
          id={`${props.idPrefix ?? ''}buyer-detail-extra`}
          value={props.extraDetail}
          onChange={(e) => props.onExtraDetailChange(e.target.value)}
          aria-describedby={`${props.idPrefix ?? ''}buyer-detail-extra-note`}
          autoComplete="off"
          maxLength={300}
          className="mt-1 w-full px-2 py-1.5 border border-[#8B93B8] bg-[#E7EAF6] text-[#171A2E] font-mono text-[11px]"
        />
        <p
          id={`${props.idPrefix ?? ''}buyer-detail-extra-note`}
          className="text-[11px] font-mono text-[#4E5570] mt-0.5"
        >
          Extra buyer detail in your own words. Do not repeat the fields
          above; a repeat is sent once.
        </p>
      </div>
      {anyTyped && (
        <p className="text-[11px] font-mono text-[#4E5570] mt-2">
          Detail that will be sent ({assessment.sendableDetail.length}/
          {STAKE_DETAIL_MAX_CHARS} characters):{' '}
          {assessment.sendableDetail
            ? `"${assessment.sendableDetail}"`
            : 'none — every part is withheld or empty, so no buyer detail is sent.'}
        </p>
      )}
      <p className="text-[11px] font-mono text-[#4E5570] mt-1" role="status">
        {statusLine}
      </p>
      {anyTyped && (
        <p className="text-[11px] font-mono text-[#4E5570] mt-1">
          {assessment.disclosure}
          {assessment.validationErrors.length
            ? ` ${assessment.validationErrors.join(' ')}`
            : ''}
        </p>
      )}
    </div>
  );
}
