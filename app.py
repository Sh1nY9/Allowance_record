#!/usr/bin/env python3
"""DAA 웹 화면.

Claude API 키는 입력란으로 받아 그 분석 한 번에만 쓴다. 파일·로그·세션 어디에도 저장하지 않는다.
DB 접속 정보는 서버 환경변수(MYSQL_*)에서 읽는다. DAA_SQLITE=파일 을 주면 SQLite 로 동작한다.

실행: ./run_web.sh  (기본 http://127.0.0.1:5050)
"""
import base64
import datetime as dt
import os
from pathlib import Path

from flask import Flask, render_template, request
from markdown_it import MarkdownIt

import analyzer

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024

REPORTS = analyzer.HERE / "reports"
SQLITE = os.environ.get("DAA_SQLITE")

# Claude 가 쓴 마크다운을 HTML 로 바꾼다. html=False: 본문에 섞인 HTML 태그는 실행되지 않고 글자로 보인다.
markdown = MarkdownIt("commonmark", {"html": False}).enable("table")


@app.template_filter("cell")
def cell(value):
    return analyzer.fmt(value).replace("\\|", "|")


def source_label():
    if SQLITE:
        return f"SQLite · {Path(SQLITE).name}"
    host = os.environ.get("MYSQL_HOST", "localhost")
    port = os.environ.get("MYSQL_PORT", "3306")
    return f"MySQL · {host}:{port}/{os.environ.get('MYSQL_DB', 'allowance')}"


def page(status=200, **ctx):
    return render_template("index.html", source=source_label(), model=analyzer.MODEL, **ctx), status


@app.after_request
def headers(resp):
    resp.headers["Cache-Control"] = "no-store"
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["Referrer-Policy"] = "no-referrer"
    return resp


@app.get("/")
def index():
    return page()


@app.post("/analyze")
def analyze():
    mock = request.form.get("mock") == "on"
    api_key = request.form.get("api_key", "").strip()
    if not mock and not api_key:
        return page(400, error="Claude API 키를 입력하거나 'API 없이 SQL 만 실행'을 고르세요.", mock=mock)

    try:
        steps = analyzer.load_steps(analyzer.DEFAULT_SQL)
        results, engine = analyzer.run_steps(steps, SQLITE, interactive=False)
        api = None if mock else analyzer.write_with_claude(analyzer.results_text(results), api_key=api_key)
    except analyzer.AnalyzerError as e:
        return page(502, error=str(e), mock=mock)

    made_at = dt.datetime.now().astimezone()
    report = analyzer.build_report(results, engine, api, made_at)
    name = f"DB-분석-레포트-{made_at:%Y%m%d-%H%M%S}{'-mock' if mock else ''}.md"
    REPORTS.mkdir(exist_ok=True)
    (REPORTS / name).write_text(report, encoding="utf-8")

    return page(
        mock=mock,
        results=results,
        engine=engine,
        api=api,
        made_at=made_at.strftime("%Y-%m-%d %H:%M:%S"),
        body_html=markdown.render(api.body if api else analyzer.MOCK_BODY),
        total_rows=sum(len(r.rows) for r in results),
        total_ms=sum(r.ms for r in results),
        report_name=name,
        report_b64=base64.b64encode(report.encode("utf-8")).decode("ascii"),
    )


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", "5050")))
