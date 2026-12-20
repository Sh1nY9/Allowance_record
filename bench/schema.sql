-- 인덱스 실험용 표. 앱의 expense 와 열은 같지만 기본키 말고는 아무것도 없다.
--   외래키를 걸면 InnoDB 가 그 열에 인덱스를 자동으로 만들어 "인덱스 없는" 출발점을 만들 수 없고,
--   미래 날짜 트리거는 100만 건 입력을 느리게 하므로 둘 다 뺐다.
CREATE TABLE expense (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    category_no INT NOT NULL,
    payment_no  INT NOT NULL,
    amount      INT NOT NULL,
    memo        VARCHAR(50) NULL,
    spent_date  DATE NOT NULL
);
