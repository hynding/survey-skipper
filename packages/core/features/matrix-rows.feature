Feature: Matrix row logic and follow-ups
  Rows can be shown under a condition, carried forward from an earlier question, and filtered by their answer, so a
  follow-up asks only about the rows rated low. Conditions read a matrix answer as a list of rows.

  Background:
    Given a table survey:
      """
      {
        "id": "trip",
        "questions": [
          { "id": "flew", "type": "multi", "answers": [{ "value": "air_a", "text": "Air A" }, { "value": "air_b", "text": "Air B" }, { "value": "air_c", "text": "Air C" }] },
          { "id": "ate", "type": "boolean" },
          { "id": "rate", "type": "matrix", "scale": { "from": 1, "to": 5 }, "optOut": "No answer",
            "rowsFrom": { "question": "flew" },
            "rows": [{ "value": "food", "text": "Food", "showIf": { "==": [{ "var": "answers.ate" }, true] } }],
            "rules": [{ "if": { "some": [{ "var": "rows.rate" }, { "<=": [{ "var": "value" }, 2] }] }, "goTo": "why" }] },
          { "id": "fine", "type": "text" },
          { "id": "why", "type": "matrix", "cell": "text", "answers": [{ "value": "reason", "text": "What went wrong?" }],
            "rowsFrom": { "question": "rate", "include": "all", "where": { "<=": [{ "var": "value" }, 2] } } },
          { "id": "again", "type": "single", "answersFrom": { "question": "rate", "where": { ">=": [{ "var": "value" }, 4] } } }
        ]
      }
      """

  Scenario: Rows come from the options picked earlier, and a row's showIf hides it
    Given a table session that answers "flew" with ["air_a", "air_c"] and "ate" with false
    Then the rows of "rate" in the session are ["air_a", "air_c"]
    Given a table session that answers "flew" with ["air_b"] and "ate" with true
    Then the rows of "rate" in the session are ["air_b", "food"]

  Scenario: A follow-up asks only about the rows rated low
    Given a table session that answers "flew" with ["air_a", "air_b", "air_c"] and "ate" with true
    When the table session answers "rate" with {"air_a": 2, "air_b": 5, "air_c": "na", "food": 1}
    Then the table session is on "why"
    And the rows of "why" in the session are ["air_a", "food"]
    And answering table question "why" with {"air_a": {"reason": "Late"}} gives "ok"
    And answering table question "why" with {"air_a": {"reason": 3}} gives "type"
    And answering table question "why" with {"air_b": {"reason": "Fine"}} gives "option"
    And the options of "again" in the session are ["air_b"]

  Scenario: With no low ratings the follow-up is routed past
    Given a table session that answers "flew" with ["air_a"] and "ate" with false
    When the table session answers "rate" with {"air_a": 4}
    Then the table session is on "fine"
    And "why" is not shown

  Scenario: Lint checks row conditions and row sources
    Then linting the table survey reports no "unknown-reference"
    And linting a question with rows from "nowhere" reports "unknown-reference"
