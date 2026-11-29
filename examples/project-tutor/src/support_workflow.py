# Illustrative support workflow. Synthetic teaching source, Apache-2.0.
# Conditional graph-style routing; no LangGraph dependency or runtime.
from typing import TypedDict


class Ticket(TypedDict):
    category: str
    urgent: bool
    verified: bool
    attempts: int
    route: str
    reply: str


def choose_route(ticket: Ticket) -> str:
    if not ticket["verified"]:
        return "verify"
    if ticket["urgent"] or ticket["attempts"] >= 2:
        return "human"
    if ticket["category"] == "billing":
        return "billing"
    return "knowledge"


def verify(ticket: Ticket) -> Ticket:
    return {**ticket, "route": "verify", "reply": "Verify identity first."}


def human(ticket: Ticket) -> Ticket:
    return {**ticket, "route": "human", "reply": "A teammate will review."}


def billing(ticket: Ticket) -> Ticket:
    return {**ticket, "route": "billing", "reply": "Check the invoice guide."}


def knowledge(ticket: Ticket) -> Ticket:
    return {**ticket, "route": "knowledge", "reply": "Check the help guide."}


NODES = {
    "verify": verify,
    "human": human,
    "billing": billing,
    "knowledge": knowledge,
}


def handle(ticket: Ticket) -> Ticket:
    route = choose_route(ticket)
    return NODES[route](ticket)


EXAMPLE: Ticket = {
    "category": "billing",
    "urgent": True,
    "verified": False,
    "attempts": 2,
    "route": "",
    "reply": "",
}
# Reason about handle(EXAMPLE): verification takes priority over urgency.
# The example is not invoked; SkillProof reads this file as text only.
