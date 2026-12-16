Feature: Checkbox and dropdown grids
  A matrix question's `cell` says what each row asks: one column (radio, the default, or a dropdown), or several
  (checkbox). A column marked `exclusive`, such as "None", cannot be picked with others.

  Background:
    Given a table survey:
      """
      {
        "id": "devices",
        "questions": [
          { "id": "use", "type": "matrix", "cell": "checkbox", "validation": { "maxSelected": 2, "minRows": 1 },
            "rows": [{ "value": "email", "text": "Email" }, { "value": "chat", "text": "Chat" }],
            "answers": [{ "value": "phone", "score": 1 }, { "value": "laptop", "score": 2 }, { "value": "tablet" },
                        { "value": "none", "text": "None", "exclusive": true }] },
          { "id": "often", "type": "matrix", "cell": "select", "scale": { "preset": "frequency-5" },
            "rows": [{ "value": "run" }, { "value": "swim" }] },
          { "id": "extras", "type": "multi",
            "answers": [{ "value": "wifi" }, { "value": "meal" }, { "value": "nothing", "exclusive": true }] }
        ]
      }
      """

  Scenario Outline: Answering grids with several or one choice per row
    Then answering table question "<question>" with <value> gives "<result>"

    Examples:
      | question | value                                         | result      |
      | use      | {"email": ["phone", "laptop"], "chat": []}    | ok          |
      | use      | {"email": ["none"]}                           | ok          |
      | use      | {"email": ["phone", "none"]}                  | exclusive   |
      | use      | {"email": ["phone", "laptop", "tablet"]}      | maxSelected |
      | use      | {"email": ["phone", "phone"]}                 | duplicate   |
      | use      | {"email": ["watch"]}                          | option      |
      | use      | {"email": "phone"}                            | type        |
      | use      | {"email": []}                                 | minRows     |
      | often    | {"run": 3, "swim": 1}                         | ok          |
      | often    | {"run": [3]}                                  | type        |
      | extras   | ["wifi", "meal"]                              | ok          |
      | extras   | ["wifi", "nothing"]                           | exclusive   |

  Scenario: Checkbox grids score, count, format and export each pick
    Given table sessions that answer "use" with {"email": ["phone", "laptop"], "chat": ["laptop"]}
    Then the score for "use" answered {"email": ["phone", "laptop"], "chat": ["laptop"]} is 5
    And the table distribution of "use" is {"email: phone": 1, "email: laptop": 1, "chat: laptop": 1}
    And the table export has "use:email" ["phone","laptop"] and "use:chat" ["laptop"]
    And the answer {"email": ["phone", "laptop"], "chat": ["laptop"]} reads "email: [phone, laptop], chat: [laptop]"

  Scenario: The new fields validate against the JSON schema
    Then the saved survey validates against the JSON schema

  Scenario: Row statistics give means, medians and top and bottom boxes, leaving opt-out answers out
    Given a table survey:
      """
      {
        "id": "stats",
        "questions": [
          { "id": "rate", "type": "matrix", "scale": { "from": 1, "to": 5 }, "optOut": "No answer",
            "rows": [{ "value": "food", "weight": 2 }, { "value": "seat" }],
            "answers": [] }
        ]
      }
      """
    Given table sessions that answer "rate" with {"food": 5, "seat": 1}
    And table sessions that answer "rate" with {"food": 4, "seat": "na"}
    And table sessions that answer "rate" with {"food": 1}
    Then the row stats of "rate" row "food" are {"answered": 3, "distribution": {"5": 1, "4": 1, "1": 1}, "optOut": 0, "mean": 3.3333333333333335, "median": 4, "topBox": 0.6666666666666666, "bottomBox": 0.3333333333333333}
    And the row stats of "rate" row "seat" are {"answered": 2, "distribution": {"1": 1, "na": 1}, "optOut": 1, "mean": 1, "median": 1, "topBox": 0, "bottomBox": 1}
    And the score for "rate" answered {"food": 5, "seat": 1} is 0
