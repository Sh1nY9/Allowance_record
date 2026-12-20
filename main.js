const express = require('express');
const app = express();
const port = process.env.PORT || 3000;
const template = require('./template');
const sanitizeHtml = require('sanitize-html');
const mysql      = require('mysql2');
const fs = require('fs');
// [업그레이드] MySQL 8 의 기본 인증은 TLS 없이 접속하면 서버의 공개키로 비밀번호를 암호화해 보낸다.
//   그 공개키를 접속 중에 받으면 중간에서 바꿔치기될 수 있으므로, 서버에서 꺼내 둔 파일을 쓴다
//   (scripts/db.sh 가 .secrets/mysql_public_key.pem 으로 꺼내 둔다).
const serverPublicKey = process.env.DB_PUBLIC_KEY_FILE ? fs.readFileSync(process.env.DB_PUBLIC_KEY_FILE, 'utf8') : undefined;
// [업그레이드] 연결 풀 (발표 「더 해 보고 싶은 것」: 오래 쉬어도 끊기지 않도록)
//   createConnection 은 연결 하나를 계속 쓰므로 DB 가 그 연결을 끊으면 다음 쿼리에서 서버가 멈췄다.
//   createPool 은 연결 몇 개를 두고 빌려 쓰며, 끊긴 연결은 버리고 새로 만든다. query 쓰는 법은 같다.
const db = mysql.createPool({
  connectionLimit : 5,
  // 접속 정보는 환경 변수로 받는다(원본은 배포용 DB 주소가 여기에 적혀 있었다). 기본값은 이 컴퓨터의 MySQL.
  host     : process.env.DB_HOST || '127.0.0.1',
  user     : process.env.DB_USER,
  password : process.env.DB_PASSWORD,
  database : process.env.DB_NAME || 'allowance_record',
  port : Number(process.env.DB_PORT || 3307),
  // [추가 학습/변경] 4. dateStrings: true
  //   createConnection의 옵션이다. 기본값에서는 DATE가 날짜 객체로 와서 시간대까지 붙은 긴 문장으로
  //   찍힌다. true로 두면 DB의 날짜를 문자열 그대로 받아 화면과 날짜 입력칸에 바로 쓴다.
  //   결과: 수정 화면의 날짜 입력칸에 2026-09-01이 그대로 채워진다.
  dateStrings : true,
  serverPublicKey : serverPublicKey,
  ssl : process.env.DB_SSL === '1' ? { rejectUnauthorized: false } : undefined
});

// [업그레이드] 6회 최소 권한: 읽기 전용 계정(daa_reader)의 풀
//   분석 화면(/monthly, /insights, /schema)은 이 풀로만 질의한다. 코드에 실수가 있어도
//   이 화면들은 데이터를 바꿀 수 없다(바꾸려 하면 DB 가 1142 로 거부한다).
const reader = mysql.createPool({
  connectionLimit : 3,
  host     : process.env.DB_HOST || '127.0.0.1',
  user     : process.env.READER_USER || process.env.DB_USER,
  password : process.env.READER_PASSWORD || process.env.DB_PASSWORD,
  database : process.env.DB_NAME || 'allowance_record',
  port : Number(process.env.DB_PORT || 3307),
  dateStrings : true,
  serverPublicKey : serverPublicKey,
  ssl : process.env.DB_SSL === '1' ? { rejectUnauthorized: false } : undefined
});

app.use(express.urlencoded({ extended: true }));

// [생성형 AI 활용]
// 목록, 상세, 조건별 조회에서 같이 쓰는 JOIN 쿼리 (expense + category + payment)
// [추가 학습/변경] 3. listSql 변수
//   공통 부분(select … join)을 변수에 저장하고, 쓸 때마다 문자열 뒤에 ' where …'를 이어
//   붙인다. 목록·상세·조회에서 같은 JOIN 쿼리를 매번 쓰지 않아도 된다. 수업에서는 query 안에 SQL을
//   바로 썼다.
//   결과: 목록·상세·조회가 같은 listSql을 쓰므로, 쿼리를 한 곳만 고치면 된다.
// [업그레이드] 5회 뷰: 이 JOIN 은 이제 DB 의 뷰 v_expense 에 있다(db/v2/04_views.sql).
//   뒤에 붙이는 where 조건이 e.id, e.spent_date 처럼 쓰므로 뷰에도 별칭 e 를 붙인다.
const listSql = `select e.id, e.spent_date, e.category, e.payment, e.amount, e.memo
    from v_expense e`;

function menu(id) {
    return template.menu(id);
}

// 안내 한 줄짜리 화면
function notice(message) {
    return template.html(menu(null), template.notice(message));
}

// [업그레이드] DB 오류 처리
//   원본의 if (err) throw err 는 DB 가 입력을 거부하면(외래키, CHECK, 트리거) 서버를 멈췄다.
//   DB 가 거부한 이유는 400 과 안내로, 그 밖의 오류는 500 과 일반 문구로 바꾼다(자세한 내용은 서버 로그에만).
const dbMessages = {
    3819: '입력값이 허용 범위를 벗어났습니다.',            // CHECK 위반
    1452: '존재하지 않는 카테고리나 결제수단입니다.',      // 외래키: 없는 번호를 가리킴
    1451: '이 항목을 쓰는 지출이 있어 삭제할 수 없습니다.', // 외래키: RESTRICT
    1062: '이미 같은 이름이 있습니다.',                    // UNIQUE
    1406: '입력한 글자가 너무 깁니다 (이름 20자, 메모 50자 이하).', // VARCHAR 초과
    1264: '값이 너무 큽니다.'                              // INT 범위 초과
};
function dbError(res, err) {
    if (err.status) {
        // 앱이 정한 업무 규칙 위반 (트랜잭션을 되돌린 뒤 여기로 온다)
        return res.status(err.status).send(notice(err.message));
    }
    if (err.sqlState === '45000') {
        // 트리거가 SIGNAL 로 보낸 메시지
        return res.status(400).send(notice(err.sqlMessage));
    }
    if (dbMessages[err.errno]) {
        return res.status(400).send(notice(dbMessages[err.errno]));
    }
    console.error(err);
    return res.status(500).send(notice('서버 오류가 발생했습니다.'));
}

// [생성형 AI 활용]
function clean(text) {
    // [추가 학습/변경] 7. replaceAll()
    //   문자열 안에서 찾을 글자를 모두 한꺼번에 바꾼다. sanitizeHtml은 큰따옴표를 바꾸지 않아
    //   value="…"가 깨지므로, 큰따옴표가 여러 개여도 전부 &quot;로 바꾼다.
    //   결과: 입력칸에는 큰따옴표가 정상적으로 표시되고, 따옴표로 속성을 끼워 넣는 입력도 막힌다.
    return sanitizeHtml(text).replaceAll('"', '&quot;');
}
// 카테고리·결제수단 이름은 태그를 하나도 남기지 않는다(메모의 원래 동작은 그대로 둔다).
function cleanName(text) {
    return sanitizeHtml(text, { allowedTags: [], allowedAttributes: {} }).replaceAll('"', '&quot;');
}

// [생성형 AI 활용]
// 등록, 수정에서 입력값을 검사하고 정리해서 돌려줌. 잘못된 입력이면 null
// [추가 학습/변경] 8. 객체 단축 표기
//   객체 안에 변수 이름만 쓰면 이름과 값이 같은 항목이 된다. readExpense가 값 다섯 개를 이름을 두 번
//   쓰지 않고 돌려주고, 부르는 쪽은 e.amount처럼 꺼내 쓴다.
//   결과: 날짜나 금액이 잘못되면 객체 대신 null을 돌려주고, 등록·수정 라우트가 400 응답을 보낸다.
function readExpense(body) {
    const spentDate = clean(body.spent_date);
    const amount = Number(body.amount);
    const memo = body.memo === '' ? null : clean(body.memo);
    const categoryNo = Number(body.category_no);
    const paymentNo = Number(body.payment_no);
    if (spentDate === '' || !Number.isInteger(amount) || amount <= 0) {
        return null;
    }
    return { spentDate, amount, memo, categoryNo, paymentNo };
}

app.get('/', (req, res) => {
    // [추가 학습/변경] 2. ORDER BY … DESC
    //   DESC는 큰 값이 먼저 오는 내림차순이다. 기준을 쉼표로 두 개 써서 날짜가 큰 순으로 정렬하고, 날짜가
    //   같으면 id가 큰(나중에 등록한) 지출이 먼저 온다.
    //   결과: 최근 날짜의 지출이 목록 맨 위에 나타난다.
    db.query(listSql + ' order by e.spent_date desc, e.id desc', function (err, expenses) {
        if (err) return dbError(res, err);
        res.send(template.html(menu(null), template.list(expenses)));
    });
});

app.get('/create', (req, res) => {
    db.query('SELECT * FROM category', function (err, categories) {
        if (err) return dbError(res, err);
        db.query('SELECT * FROM payment', function (err, payments) {
            if (err) return dbError(res, err);
            res.send(template.html(menu(null), template.create(categories, payments)));
        });
    });
});

app.post('/create', (req, res) => {
    const e = readExpense(req.body);
    if (e === null) { return res.status(400).send('날짜와 금액(1 이상의 정수)을 입력하세요.'); }
    db.query(
        'insert into expense (category_no, payment_no, amount, memo, spent_date) values (?, ?, ?, ?, ?)',
        [e.categoryNo, e.paymentNo, e.amount, e.memo, e.spentDate], function (err, results) {
        if (err) return dbError(res, err);
        res.redirect('/');
    });
});

app.get('/update/:id', (req, res) => {
    const id = Number(req.params.id);
    db.query('select * from expense where id=?', [id], function (err, results) {
        if (err) return dbError(res, err);
        if (results.length === 0) { return res.status(404).send('404 Not Found'); }
        const expense = results[0];
        db.query('SELECT * FROM category', function (err, categories) {
            if (err) return dbError(res, err);
            db.query('SELECT * FROM payment', function (err, payments) {
                if (err) return dbError(res, err);
                res.send(template.html(menu(id), template.update(expense, categories, payments)));
            });
        });
    });
});

app.post('/update', (req, res) => {
    const id = Number(req.body.id);
    const e = readExpense(req.body);
    if (e === null) { return res.status(400).send('날짜와 금액(1 이상의 정수)을 입력하세요.'); }
    db.query(
        'update expense set category_no=?, payment_no=?, amount=?, memo=?, spent_date=? where id=?',
        [e.categoryNo, e.paymentNo, e.amount, e.memo, e.spentDate, id], function (err, results) {
        if (err) return dbError(res, err);
        res.redirect(`/${id}`);
    });
});

app.get('/delete/:id', (req, res) => {
    const id = Number(req.params.id);
    db.query(listSql + ' where e.id = ?', [id], function (err, results) {
        if (err) return dbError(res, err);
        if (results.length === 0) { return res.status(404).send('404 Not Found'); }
        res.send(template.html(menu(id), template.delete(results[0])));
    });
});

app.post('/delete', (req, res) => {
    const id = Number(req.body.id);
    db.query('delete from expense where id =?', [id], function (err, results) {
        if (err) return dbError(res, err);
        res.redirect('/');
    });
});

// [생성형 AI 활용]
// 조건별 지출 조회 (기능 3)
app.get('/search', (req, res) => {
    // [추가 학습/변경] 5. const q = { … }
    //   req.query의 값을 객체 하나에 담는다. 조회 조건이 다섯 개라 따로 다루면 길어지는데, 이 q로 SQL
    //   조건을 만들고 같은 q를 화면 함수에 넘겨 입력칸에 조건을 다시 채운다.
    //   결과: 조회한 뒤에도 입력칸에 방금 넣은 조건이 그대로 남아 있다.
    const q = {
        category_no : req.query.category_no || '',
        payment_no : req.query.payment_no || '',
        start : clean(req.query.start || ''),
        end : clean(req.query.end || ''),
        memo : clean(req.query.memo || '')
    };
    // [추가 학습/변경] 6. values.push()
    //   조건 문장을 붙일 때마다 같은 순서로 값을 배열 끝에 push한다. 입력한 조건만 붙이므로 ?에 들어갈 값의
    //   개수가 요청마다 다르고, 마지막에 db.query(sql, values)로 넘기면 ?가 순서대로 채워진다.
    //   결과: 값을 SQL 문자열에 이어 붙이지 않아 SQL 주입을 막고, 조건 개수가 달라도 같은 코드가 동작한다.
    let sql = listSql + ' where 1=1';
    const values = [];
    if (q.category_no !== '') {
        sql += ' and e.category_no = ?';
        values.push(Number(q.category_no));
    }
    if (q.payment_no !== '') {
        sql += ' and e.payment_no = ?';
        values.push(Number(q.payment_no));
    }
    if (q.start !== '') {
        sql += ' and e.spent_date >= ?';
        values.push(q.start);
    }
    if (q.end !== '') {
        sql += ' and e.spent_date <= ?';
        values.push(q.end);
    }
    if (q.memo !== '') {
        sql += ' and e.memo like ?';
        values.push('%' + q.memo + '%');
    }
    sql += ' order by e.spent_date desc, e.id desc';
    db.query(sql, values, function (err, expenses) {
        if (err) return dbError(res, err);
        db.query('SELECT * FROM category', function (err, categories) {
            if (err) return dbError(res, err);
            db.query('SELECT * FROM payment', function (err, payments) {
                if (err) return dbError(res, err);
                res.send(template.html(menu(null), template.search(categories, payments, expenses, q)));
            });
        });
    });
});

// [생성형 AI 활용]
// 소비 통계 (기능 5)
app.get('/stats', (req, res) => {
    const q = {
        start : clean(req.query.start || ''),
        end : clean(req.query.end || ''),
        payment_no : req.query.payment_no || '',
        min : clean(req.query.min || '')
    };
    // 기간 조건 (카테고리별, 결제수단별 집계에 모두 사용)
    let dateCond = '';
    const dateValues = [];
    if (q.start !== '') {
        dateCond += ' and e.spent_date >= ?';
        dateValues.push(q.start);
    }
    if (q.end !== '') {
        dateCond += ' and e.spent_date <= ?';
        dateValues.push(q.end);
    }
    const dateWhere = ' where 1=1' + dateCond;
    // 카테고리별 집계: 결제수단 조건과 HAVING(합계 이상) 조건을 추가로 붙임
    // [추가 학습/변경] 1. ROUND(AVG(amount))
    //   AVG가 평균을 구하고 ROUND가 소수 첫째 자리에서 반올림해 정수로 돌려준다. 평균이 4750.333…처럼
    //   길게 나오는 것을 막아, 카테고리별 통계 표에서 읽기 쉽다.
    //   결과: 카테고리별 통계의 평균 열이 4750처럼 정수로 표시된다.
    // [업그레이드] 3회 OUTER JOIN
    //   원본은 expense 에서 출발하는 JOIN 이라 그 기간에 지출이 없는 카테고리는 표에서 빠졌다.
    //   category 에서 출발해 expense 를 LEFT JOIN 하면 지출이 없는 카테고리도 0회로 남는다.
    //   그래서 기간·결제수단 조건은 WHERE 가 아니라 ON 에 붙인다(WHERE 에 두면 빈 행이 다시 걸러진다).
    let categorySql = `select c.name, count(e.id) as cnt, coalesce(sum(e.amount), 0) as total, round(avg(e.amount)) as average
        from category c
        left join expense e on e.category_no = c.id` + dateCond;
    const categoryValues = [];
    for (let i = 0; i < dateValues.length; i++) {
        categoryValues.push(dateValues[i]);
    }
    if (q.payment_no !== '') {
        categorySql += ' and e.payment_no = ?';
        categoryValues.push(Number(q.payment_no));
    }
    categorySql += ' group by c.id, c.name';
    if (q.min !== '') {
        categorySql += ' having coalesce(sum(e.amount), 0) >= ?';
        categoryValues.push(Number(q.min));
    }
    categorySql += ' order by total desc, c.id';
    // 결제수단별 집계: 기간만 적용
    const paymentSql = `select p.name, count(*) as cnt, sum(e.amount) as total
        from expense e
        join payment p on e.payment_no = p.id` + dateWhere + ' group by p.id, p.name order by total desc';
    db.query(categorySql, categoryValues, function (err, byCategory) {
        if (err) return dbError(res, err);
        db.query(paymentSql, dateValues, function (err, byPayment) {
            if (err) return dbError(res, err);
            db.query('SELECT * FROM payment', function (err, payments) {
                if (err) return dbError(res, err);
                res.send(template.html(menu(null), template.stats(payments, byCategory, byPayment, q)));
            });
        });
    });
});

// [업그레이드] 달 고르기
//   'YYYY-MM' 이면 그 달 1일('YYYY-MM-01')을, 아니면 null 을 돌려준다.
function readMonth(text) {
    const m = String(text || '').match(/^(\d{4})-(0[1-9]|1[0-2])$/);
    return m ? `${m[1]}-${m[2]}-01` : null;
}
// 고른 달이 없거나 잘못됐으면 지출이 있는 마지막 달, 지출이 없으면 이번 달.
function pickMonth(pool, text, done) {
    const month = readMonth(text);
    if (month !== null) { return done(null, month); }
    pool.query("select date_format(coalesce(max(spent_date), curdate()), '%Y-%m-01') as month from expense",
        function (err, rows) {
            if (err) return done(err);
            done(null, rows[0].month);
        });
}

// [업그레이드] 월별 통계 (발표 「더 해 보고 싶은 것」)
//   위 표는 뷰 v_monthly, 아래 월 × 카테고리 표는 뷰 v_category_month(CROSS JOIN + LEFT JOIN)를 읽는다.
app.get('/monthly', (req, res) => {
    reader.query('select month, cnt, total, average from v_monthly order by month desc', function (err, months) {
        if (err) return dbError(res, err);
        reader.query('select month, category_no, category, total from v_category_month order by month desc, category_no',
            function (err, cells) {
                if (err) return dbError(res, err);
                res.send(template.html(menu(null), template.monthly(months, cells)));
            });
    });
});

// [업그레이드] 예산 설정 (발표 「더 해 보고 싶은 것」)
//   입력칸은 카테고리마다 하나, 아래 표는 뷰 v_budget_status 에서 예산 대비 지출을 읽는다.
function renderBudget(res, month, skipped) {
    const formSql = `select c.id, c.name, b.amount
        from category c
        left join budget b on b.category_no = c.id and b.month = ?
        order by c.id`;
    db.query(formSql, [month], function (err, categories) {
        if (err) return dbError(res, err);
        db.query(`select category, budget, spent, remaining, rate, is_over
            from v_budget_status where month = ? order by rate desc`, [month], function (err, status) {
            if (err) return dbError(res, err);
            res.send(template.html(menu(null), template.budget(month, categories, status, skipped)));
        });
    });
}

app.get('/budget', (req, res) => {
    pickMonth(db, req.query.month, function (err, month) {
        if (err) return dbError(res, err);
        renderBudget(res, month, []);
    });
});

// [업그레이드] 4회 트랜잭션
//   풀의 query 는 문장마다 다른 연결을 쓸 수 있다. 트랜잭션은 한 연결 안에서만 이어지므로
//   getConnection 으로 연결 하나를 빌려 START TRANSACTION → work → COMMIT, 실패하면 ROLLBACK 한다.
//   work(conn, done) 는 끝나면 done(null) 을, 되돌려야 하면 done(오류) 를 부른다.
function withTransaction(work, finish) {
    db.getConnection(function (err, conn) {
        if (err) return finish(err);
        conn.beginTransaction(function (err) {
            if (err) {
                conn.release();
                return finish(err);
            }
            work(conn, function (err) {
                if (err) {
                    return conn.rollback(function () {
                        conn.release();
                        finish(err);
                    });
                }
                conn.commit(function (err) {
                    if (err) {
                        return conn.rollback(function () {
                            conn.release();
                            finish(err);
                        });
                    }
                    conn.release();
                    finish(null);
                });
            });
        });
    });
}

// 지난달 예산 복사: 이번 달 예산을 지우고 지난달 것을 넣는다.
//   SQL 은 오류 없이 돌아도 복사된 행이 0 이면 업무 규칙 위반이다(4회 ⑤). 그러면 ROLLBACK 해서
//   앞에서 지운 이번 달 예산까지 되살린다.
app.post('/budget/copy', (req, res) => {
    const month = readMonth(req.body.month);
    if (month === null) { return res.status(400).send(notice('달을 확인하세요.')); }
    withTransaction(function (conn, done) {
        conn.query('delete from budget where month = ?', [month], function (err) {
            if (err) return done(err);
            conn.query(`insert into budget (category_no, month, amount)
                select category_no, ?, amount from budget where month = ?`,
                [month, previousMonth(month)], function (err, result) {
                if (err) return done(err);
                if (result.affectedRows === 0) {
                    return done({ status: 400, message: '지난달 예산이 없어 복사하지 않았습니다.' });
                }
                done(null);
            });
        });
    }, function (err) {
        if (err) return dbError(res, err);
        res.redirect('/budget?month=' + month.slice(0, 7));
    });
});

// 예산 일괄 저장: 카테고리 한 줄 = 두 문장(그 달 예산 DELETE → 새 값 INSERT). 빈 칸은 DELETE 만.
//   줄마다 SAVEPOINT 를 찍고, 새 값이 CHECK(금액 > 0)나 INT 범위에 걸리면 그 줄만
//   ROLLBACK TO SAVEPOINT 로 되돌린다. DELETE 까지 취소되므로 원래 예산이 살아나고,
//   나머지 줄은 COMMIT 된다. 금액의 크기 검사는 앱이 하지 않고 DB 에 맡긴다.
app.post('/budget', (req, res) => {
    const month = readMonth(req.body.month);
    if (month === null) { return res.status(400).send(notice('달을 확인하세요.')); }
    db.query('select id, name from category order by id', function (err, categories) {
        if (err) return dbError(res, err);
        const lines = [];
        const skippedIds = [];
        for (let i = 0; i < categories.length; i++) {
            const text = String(req.body['amount_' + categories[i].id] || '').trim();
            if (text === '') {                                           // 빈 칸: 그 달 예산을 지운다
                lines.push({ id: categories[i].id, amount: null });
                continue;
            }
            if (!/^-?\d+$/.test(text)) {                                 // 숫자가 아님: 문장을 만들지 않는다
                skippedIds.push(categories[i].id);
                continue;
            }
            lines.push({ id: categories[i].id, amount: Number(text) });
        }
        withTransaction(function (conn, done) {
            function step(k) {
                if (k === lines.length) { return done(null); }
                const line = lines[k];
                const savepoint = 'line_' + line.id;
                conn.query('SAVEPOINT ' + savepoint, function (err) {
                    if (err) return done(err);
                    conn.query('delete from budget where category_no = ? and month = ?', [line.id, month], function (err) {
                        if (err) return done(err);
                        if (line.amount === null) { return step(k + 1); }
                        conn.query('insert into budget (category_no, month, amount) values (?, ?, ?)',
                            [line.id, month, line.amount], function (err) {
                            if (err && (err.errno === 3819 || err.errno === 1264)) {
                                return conn.query('ROLLBACK TO SAVEPOINT ' + savepoint, function (err) {
                                    if (err) return done(err);
                                    skippedIds.push(line.id);
                                    step(k + 1);
                                });
                            }
                            if (err) return done(err);
                            step(k + 1);
                        });
                    });
                });
            }
            step(0);
        }, function (err) {
            if (err) return dbError(res, err);
            if (skippedIds.length === 0) { return res.redirect('/budget?month=' + month.slice(0, 7)); }
            const skipped = categories.filter((c) => skippedIds.includes(c.id)).map((c) => c.name);
            renderBudget(res, month, skipped);
        });
    });
});

// [업그레이드] 3회 서브쿼리와 집합 연산: 자동 분석
//   카드마다 질의와 그 결과를 함께 보여 준다. ? 에는 고른 달(m)과 지난달(p)의 1일이 들어간다.
//   한 달 범위는 spent_date >= m AND spent_date < m + INTERVAL 1 MONTH 로 쓴다.
const expenseColumns = [['spent_date', '날짜'], ['category', '카테고리'], ['amount', '금액', 'won'], ['memo', '메모']];
const insightCards = [
    {
        title: '이 달 평균보다 큰 지출',
        tag: '단일행 서브쿼리',
        queries: [{
            columns: expenseColumns,
            sql: `SELECT spent_date, category, amount, memo
FROM v_expense
WHERE spent_date >= ? AND spent_date < ? + INTERVAL 1 MONTH
  AND amount > (SELECT AVG(amount) FROM expense
                WHERE spent_date >= ? AND spent_date < ? + INTERVAL 1 MONTH)
ORDER BY amount DESC`,
            values: (m, p) => [m, m, m, m]
        }]
    },
    {
        title: '평소보다 크게 쓴 지출 (같은 카테고리 평균의 2배 초과)',
        tag: '연관 서브쿼리',
        queries: [{
            columns: expenseColumns,
            sql: `SELECT e.spent_date, e.category, e.amount, e.memo
FROM v_expense e
WHERE e.spent_date >= ? AND e.spent_date < ? + INTERVAL 1 MONTH
  AND e.amount > 2 * (SELECT AVG(e2.amount) FROM expense e2
                      WHERE e2.category_no = e.category_no)
ORDER BY e.amount DESC`,
            values: (m, p) => [m, m]
        }]
    },
    {
        title: '이 달 한 번도 안 쓴 카테고리',
        tag: 'NOT EXISTS',
        queries: [{
            columns: [['name', '카테고리']],
            sql: `SELECT c.name
FROM category c
WHERE NOT EXISTS (SELECT 1 FROM expense e
                  WHERE e.category_no = c.id
                    AND e.spent_date >= ? AND e.spent_date < ? + INTERVAL 1 MONTH)
ORDER BY c.id`,
            values: (m, p) => [m, m]
        }]
    },
    {
        title: '예산을 넘은 카테고리의 지출',
        tag: '다중행 서브쿼리 IN',
        queries: [{
            columns: expenseColumns,
            sql: `SELECT spent_date, category, amount, memo
FROM v_expense
WHERE spent_date >= ? AND spent_date < ? + INTERVAL 1 MONTH
  AND category_no IN (SELECT category_no FROM v_budget_status
                      WHERE month = ? AND is_over = 1)
ORDER BY spent_date`,
            values: (m, p) => [m, m, m]
        }]
    },
    {
        title: '지난달과 비교',
        tag: 'INTERSECT · EXCEPT',
        queries: [{
            label: '지난달과 이 달 모두 쓴 카테고리',
            columns: [['name', '카테고리']],
            sql: `SELECT c.name FROM expense e JOIN category c ON c.id = e.category_no
WHERE e.spent_date >= ? AND e.spent_date < ? + INTERVAL 1 MONTH
INTERSECT
SELECT c.name FROM expense e JOIN category c ON c.id = e.category_no
WHERE e.spent_date >= ? AND e.spent_date < ? + INTERVAL 1 MONTH`,
            values: (m, p) => [p, p, m, m]
        }, {
            label: '지난달엔 쓰고 이 달엔 안 쓴 카테고리',
            columns: [['name', '카테고리']],
            sql: `SELECT c.name FROM expense e JOIN category c ON c.id = e.category_no
WHERE e.spent_date >= ? AND e.spent_date < ? + INTERVAL 1 MONTH
EXCEPT
SELECT c.name FROM expense e JOIN category c ON c.id = e.category_no
WHERE e.spent_date >= ? AND e.spent_date < ? + INTERVAL 1 MONTH`,
            values: (m, p) => [p, p, m, m]
        }]
    },
    {
        title: '카테고리별 합계와 전체 합계',
        tag: 'UNION ALL',
        queries: [{
            columns: [['category', '카테고리'], ['total', '합계', 'won']],
            sql: `SELECT c.name AS category, SUM(e.amount) AS total
FROM expense e JOIN category c ON c.id = e.category_no
WHERE e.spent_date >= ? AND e.spent_date < ? + INTERVAL 1 MONTH
GROUP BY c.id, c.name
UNION ALL
SELECT '합계', SUM(amount)
FROM expense
WHERE spent_date >= ? AND spent_date < ? + INTERVAL 1 MONTH`,
            values: (m, p) => [m, m, m, m]
        }]
    }
];

// 'YYYY-MM-01' 의 지난달 1일
function previousMonth(month) {
    let year = Number(month.slice(0, 4));
    let mon = Number(month.slice(5, 7)) - 1;
    if (mon === 0) {
        year -= 1;
        mon = 12;
    }
    return `${year}-${String(mon).padStart(2, '0')}-01`;
}

// 질의 여러 개를 차례로 돌려 결과들을 같은 순서의 배열로 돌려준다. queries: [[sql, values], ...]
function runAll(pool, queries, done) {
    const results = [];
    function step(k) {
        if (k === queries.length) { return done(null, results); }
        pool.query(queries[k][0], queries[k][1], function (err, rows) {
            if (err) return done(err);
            results.push(rows);
            step(k + 1);
        });
    }
    step(0);
}

// 카드의 질의를 차례로 돌려 결과 행 배열들을 같은 순서로 돌려준다.
function runInsights(pool, month, done) {
    const prev = previousMonth(month);
    const queries = [];
    for (let i = 0; i < insightCards.length; i++) {
        for (let j = 0; j < insightCards[i].queries.length; j++) {
            const q = insightCards[i].queries[j];
            queries.push([q.sql, q.values(month, prev)]);
        }
    }
    runAll(pool, queries, done);
}

app.get('/insights', (req, res) => {
    pickMonth(reader, req.query.month, function (err, month) {
        if (err) return dbError(res, err);
        runInsights(reader, month, function (err, results) {
            if (err) return dbError(res, err);
            res.send(template.html(menu(null), template.insights(month, insightCards, results)));
        });
    });
});

// [업그레이드] 5회 데이터 사전 + 6회 권한: DB 구조
//   information_schema 로 DB 가 자기 구조를 보여 준다. 읽기 계정으로 질의하므로 맨 아래 SHOW GRANTS 는
//   그 계정의 권한이다.
const schemaQueries = [
    [`select table_name, table_type from information_schema.tables
      where table_schema = database() order by table_type, table_name`],
    [`select c.table_name, c.column_name, c.column_type, c.is_nullable, c.column_default
      from information_schema.columns c
      join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
      where c.table_schema = database() and t.table_type = 'BASE TABLE'
      order by c.table_name, c.ordinal_position`],
    [`select tc.table_name, tc.constraint_name, tc.constraint_type,
             group_concat(k.column_name order by k.ordinal_position) as columns,
             max(k.referenced_table_name) as ref_table, rc.delete_rule, cc.check_clause
      from information_schema.table_constraints tc
      left join information_schema.key_column_usage k
             on k.constraint_schema = tc.constraint_schema and k.table_name = tc.table_name
            and k.constraint_name = tc.constraint_name
      left join information_schema.referential_constraints rc
             on rc.constraint_schema = tc.constraint_schema and rc.constraint_name = tc.constraint_name
      left join information_schema.check_constraints cc
             on cc.constraint_schema = tc.constraint_schema and cc.constraint_name = tc.constraint_name
      where tc.table_schema = database()
      group by tc.table_name, tc.constraint_name, tc.constraint_type, rc.delete_rule, cc.check_clause
      order by tc.table_name, tc.constraint_type, tc.constraint_name`],
    [`select table_name, index_name, seq_in_index, column_name, non_unique
      from information_schema.statistics
      where table_schema = database() order by table_name, index_name, seq_in_index`],
    [`select table_name, view_definition from information_schema.views
      where table_schema = database() order by table_name`],
    ['show grants']
];

app.get('/schema', (req, res) => {
    runAll(reader, schemaQueries, function (err, results) {
        if (err) return dbError(res, err);
        // SHOW GRANTS 는 그 계정이 받은 권한을 DB 를 가리지 않고 모두 돌려준다.
        // 이 화면은 이 DB 를 보여 주므로 전역(*.*) 줄과 이 DB 의 줄만 남긴다.
        const dbName = process.env.DB_NAME || 'allowance_record';
        results[5] = results[5].filter((row) => {
            const text = Object.values(row)[0];
            return text.includes(' ON *.* ') || text.includes(' ON `' + dbName + '`.');
        });
        const baseTables = results[0].filter((t) => t.TABLE_TYPE === 'BASE TABLE').map((t) => t.TABLE_NAME);
        // 표마다 SHOW CREATE TABLE (표 이름은 위 information_schema 결과에서만 온다)
        const creates = baseTables.map((name) => ['show create table `' + name + '`']);
        runAll(reader, creates, function (err, createResults) {
            if (err) return dbError(res, err);
            const createSql = createResults.map((rows) => rows[0]['Create Table']);
            res.send(template.html(menu(null), template.schema(results, createSql)));
        });
    });
});

// [업그레이드] 2회 제약 조건: 카테고리·결제수단 관리
//   지출이 남은 항목을 지우면 외래키(RESTRICT)가 막고(1451), 지출 없는 카테고리를 지우면
//   그 예산이 외래키(CASCADE)로 함께 지워진다. 표 이름은 아래 두 값에서만 고른다.
const kinds = ['category', 'payment'];
function readKind(body) {
    return kinds.includes(body.kind) ? body.kind : null;
}

app.get('/category', (req, res) => {
    const categorySql = `select c.id, c.name,
            count(e.id) as cnt,
            (select count(*) from budget b where b.category_no = c.id) as budgets
        from category c
        left join expense e on e.category_no = c.id
        group by c.id, c.name
        order by c.id`;
    const paymentSql = `select p.id, p.name, count(e.id) as cnt
        from payment p
        left join expense e on e.payment_no = p.id
        group by p.id, p.name
        order by p.id`;
    db.query(categorySql, function (err, categories) {
        if (err) return dbError(res, err);
        db.query(paymentSql, function (err, payments) {
            if (err) return dbError(res, err);
            res.send(template.html(menu(null), template.category(categories, payments)));
        });
    });
});

app.post('/category/add', (req, res) => {
    const kind = readKind(req.body);
    const name = cleanName(req.body.name || '').trim();
    if (kind === null || name === '') { return res.status(400).send(notice('종류와 이름을 확인하세요.')); }
    db.query(`insert into ${kind} (name) values (?)`, [name], function (err, results) {
        if (err) return dbError(res, err);
        res.redirect('/category');
    });
});

app.post('/category/rename', (req, res) => {
    const kind = readKind(req.body);
    const id = Number(req.body.id);
    const name = cleanName(req.body.name || '').trim();
    if (kind === null || name === '') { return res.status(400).send(notice('종류와 이름을 확인하세요.')); }
    db.query(`update ${kind} set name = ? where id = ?`, [name, id], function (err, results) {
        if (err) return dbError(res, err);
        res.redirect('/category');
    });
});

app.post('/category/delete', (req, res) => {
    const kind = readKind(req.body);
    const id = Number(req.body.id);
    if (kind === null) { return res.status(400).send(notice('종류를 확인하세요.')); }
    db.query(`delete from ${kind} where id = ?`, [id], function (err, results) {
        if (err) return dbError(res, err);
        res.redirect('/category');
    });
});

// [업그레이드] 4회 트랜잭션: 카테고리 합치기 (from 을 to 로)
//   지출 옮기기 → 같은 달 예산 더하기 → 더한 예산 지우기 → 남은 예산 옮기기 → 카테고리 삭제.
//   다섯 문장이 모두 되거나 하나도 안 되어야 한다. 중간에 실패하면 앞에서 옮긴 지출까지 되돌린다.
app.post('/category/merge', (req, res) => {
    const from = Number(req.body.from);
    const to = Number(req.body.to);
    const wrong = () => res.status(400).send(notice('합칠 두 카테고리를 확인하세요.'));
    if (req.body.from === '' || req.body.to === '' || !Number.isInteger(from) || !Number.isInteger(to) || from === to) {
        return wrong();
    }
    db.query('select count(*) as n from category where id in (?, ?)', [from, to], function (err, rows) {
        if (err) return dbError(res, err);
        if (rows[0].n !== 2) return wrong();
        const steps = [
            ['update expense set category_no = ? where category_no = ?', [to, from]],
            [`update budget a join budget b on a.month = b.month
                set a.amount = a.amount + b.amount
                where a.category_no = ? and b.category_no = ?`, [to, from]],
            [`delete b from budget b join budget a on a.month = b.month and a.category_no = ?
                where b.category_no = ?`, [to, from]],
            ['update budget set category_no = ? where category_no = ?', [to, from]],
            ['delete from category where id = ?', [from]]
        ];
        withTransaction(function (conn, done) {
            function step(k) {
                if (k === steps.length) { return done(null); }
                conn.query(steps[k][0], steps[k][1], function (err) {
                    if (err) return done(err);
                    step(k + 1);
                });
            }
            step(0);
        }, function (err) {
            if (err) return dbError(res, err);
            res.redirect('/category');
        });
    });
});

app.get('/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) { return res.status(404).send('404 Not Found'); }
    db.query(listSql + ' where e.id = ?', [id], function (err, results) {
        if (err) return dbError(res, err);
        if (results.length === 0) { return res.status(404).send('404 Not Found'); }
        res.send(template.html(menu(id), template.read(results[0])));
    });
});

app.listen(port, () => {
    console.log(`server running on PORT ${port}`);
});
