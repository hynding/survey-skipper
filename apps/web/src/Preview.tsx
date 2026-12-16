import { useState } from 'react';
import type { AnswerValue, SurveyDefinition } from 'survey-skipper';
import { useSurvey } from 'survey-skipper-react';
import { MediaList } from './Media';
import { isStoryChoice, QuestionField } from './QuestionField';

/** Runs the definition in the browser, without saving anything, so authors can try their rules. */
export function Preview({ definition, context }: { definition: SurveyDefinition; context?: Record<string, unknown> }) {
  const survey = useSurvey(definition, context ? { context } : {});
  const [drafts, setDrafts] = useState<Record<string, AnswerValue | undefined>>({});
  const inputs = definition.toJSON().questions;
  const story = definition.mode === 'story';

  const back = () => {
    setDrafts({});
    survey.back();
  };

  if (survey.finished) {
    const content = survey.endingContent;
    return (
      <div className={story ? 'preview story-ending' : 'preview'}>
        <p>
          Finished{survey.ending ? <> with ending <strong>{survey.ending}</strong></> : null}.
        </p>
        {content?.title !== undefined ? <h3>{content.title}</h3> : null}
        <MediaList media={content?.media} />
        {content?.text !== undefined ? <p className="ending-text">{content.text}</p> : null}
        <div className="actions">
          <button type="button" disabled={!survey.canGoBack} onClick={back}>Back</button>
        </div>
      </div>
    );
  }

  const first = survey.page[0];
  const choosing = story && survey.page.length === 1 && first !== undefined && isStoryChoice({ type: first.type, answers: survey.optionsOf(first) });

  return (
    <form
      className={story ? 'preview story' : 'preview'}
      onSubmit={(e) => {
        e.preventDefault();
        let ok = true;
        for (const q of survey.page) {
          const draft = drafts[String(q.id)];
          if (draft !== undefined && !survey.answer({ value: draft }, q)) {
            ok = false;
          }
        }
        if (ok && survey.next()) {
          setDrafts({});
        }
      }}
    >
      {survey.page.map((q) => {
        const id = String(q.id);
        const index = definition.indexOf(q.id);
        const input = (index === undefined ? undefined : inputs[index]) ?? { id: q.id };
        return (
          <QuestionField
            key={id}
            question={{ ...input, answers: survey.optionsOf(q), displayText: survey.textOf(q) }}
            value={id in drafts ? drafts[id] : survey.valueOf(q)}
            errors={survey.errors[id]}
            onChange={(v) => {
              setDrafts((d) => ({ ...d, [id]: v }));
            }}
            story={story}
            onChoose={
              choosing
                ? (v) => {
                    if (survey.answer({ value: v }, q) && survey.next()) {
                      setDrafts({});
                    }
                  }
                : undefined
            }
          />
        );
      })}
      <div className="actions">
        <button type="button" disabled={!survey.canGoBack} onClick={back}>Back</button>
        {choosing ? null : <button type="submit">{story ? 'Continue' : 'Next'}</button>}
      </div>
    </form>
  );
}
