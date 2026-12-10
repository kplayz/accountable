"""GET /dashboard: every figure on the dashboard, as spec 3.7 defines them."""

from datetime import date, timedelta
from typing import Any

from fastapi import APIRouter, Request
from sqlalchemy import BigInteger, and_, case, cast, func, or_, select

from backend import rules, settings, timeline
from backend.db import Conn, activities, deals
from backend.schemas import Dashboard

router = APIRouter(tags=["dashboard"])

# Value x probability for expected revenue, in BIGINT: Postgres multiplies two INTEGERs as an
# INTEGER, which stops at 2,147,483,647, and a $100,000,000 deal at 100% is 10,000,000,000.
WEIGHTED_VALUE = cast(deals.c.value, BigInteger) * deals.c.probability


def add_months(day: date, months: int) -> date:
    """The first of the month `months` after (or before) `day`'s month."""
    index = day.year * 12 + day.month - 1 + months
    return date(index // 12, index % 12 + 1, 1)


def round_dollars(weighted: int) -> int:
    """Rounds value x probability / 100 once, half up, as the board does in TypeScript."""
    return (weighted + 50) // 100


@router.get("/dashboard", response_model=Dashboard)
def dashboard(request: Request, conn: Conn) -> dict[str, Any]:
    today = settings.today(request.app.state.setup)
    this_month = today.replace(day=1)
    next_month = add_months(today, 1)
    last_month = add_months(today, -1)
    window_start = add_months(today, -11)  # "the last 12 months": this month and the 11 before
    in_window = and_(deals.c.close_date >= window_start, deals.c.close_date < next_month)
    is_open = deals.c.stage.in_(rules.OPEN_STAGES)

    open_value, open_count, weighted = conn.execute(
        select(
            func.coalesce(func.sum(deals.c.value), 0),
            func.count(),
            func.coalesce(func.sum(WEIGHTED_VALUE), 0),
        ).where(is_open)
    ).one()

    def won_between(start: date, end: date) -> dict[str, int]:
        value, number = conn.execute(
            select(func.coalesce(func.sum(deals.c.value), 0), func.count()).where(
                deals.c.stage == "won", deals.c.close_date >= start, deals.c.close_date < end
            )
        ).one()
        return {"value": value, "count": number}

    closed = dict(
        conn.execute(
            select(deals.c.stage, func.count())
            .where(deals.c.stage.in_(("won", "lost")), in_window)
            .group_by(deals.c.stage)
        ).all()
    )

    by_month: dict[str, tuple[int, int]] = {}
    won_rows = conn.execute(
        select(deals.c.close_date, deals.c.value).where(deals.c.stage == "won", in_window)
    )
    for close_date, value in won_rows:
        key = close_date.strftime("%Y-%m")
        revenue, number = by_month.get(key, (0, 0))
        by_month[key] = (revenue + value, number + 1)
    months = []
    for i in range(12):
        key = add_months(window_start, i).strftime("%Y-%m")
        revenue, number = by_month.get(key, (0, 0))
        months.append({"month": key, "revenue": revenue, "deals": number})

    # The funnel counts each deal at every stage up to the furthest one it reached.
    reach = case(
        *((deals.c.furthest_stage == s, i) for i, s in enumerate(rules.FURTHEST_ORDER)),
        else_=0,
    )
    reach_rows = conn.execute(
        select(
            reach.label("reach"),
            func.sum(deals.c.value).label("value"),
            func.count().label("count"),
        )
        .where(or_(is_open, and_(deals.c.stage.in_(("won", "lost")), in_window)))
        .group_by(reach)
    )
    reached = {r.reach: (r.value, r.count) for r in reach_rows}
    funnel = []
    for i, stage in enumerate(rules.FURTHEST_ORDER):
        later = [reached.get(j, (0, 0)) for j in range(i, len(rules.FURTHEST_ORDER))]
        funnel.append(
            {"stage": stage, "value": sum(v for v, _ in later), "count": sum(c for _, c in later)}
        )

    waiting = and_(activities.c.follow_up_date.is_not(None), activities.c.follow_up_done.is_(False))
    entries = timeline.entries_query()
    overdue = entries.where(waiting, activities.c.follow_up_date < today).order_by(
        activities.c.follow_up_date, activities.c.id
    )
    coming_up = entries.where(
        waiting,
        activities.c.follow_up_date >= today,
        activities.c.follow_up_date <= today + timedelta(days=7),
    ).order_by(activities.c.follow_up_date, activities.c.id)
    recent = entries.order_by(*timeline.NEWEST_FIRST).limit(10)

    return {
        "today": today,
        "open": {"value": open_value, "count": open_count},
        "expected": round_dollars(weighted),
        "won_this_month": won_between(this_month, next_month),
        "won_last_month": won_between(last_month, this_month),
        "win_rate": {"won": closed.get("won", 0), "lost": closed.get("lost", 0)},
        "months": months,
        "funnel": funnel,
        "follow_ups": {
            "overdue": timeline.run(conn, overdue),
            "coming_up": timeline.run(conn, coming_up),
        },
        "recent": timeline.run(conn, recent),
    }
