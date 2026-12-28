Feature: Clearing done tasks
  The board's done tasks can be cleared in one go, once a confirmation is answered.

  Scenario: The board offers Clear done
    Given Sam opens the board
    Then Sam is offered Clear done

  Scenario: Clearing removes only the done tasks
    Given Sam has a list with one open task and one done task
    When Sam clears the done tasks
    Then only the open task is left
