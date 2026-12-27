import { Document, Packer, Paragraph } from "docx";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { existsSync } from "fs";
import {
  createExamTemplate,
  inspectExamSource,
  parseQuestionText,
} from "./question-importer";

describe("question importer", () => {
  it("parses numbered text and answer choices", () => {
    const questions = parseQuestionText(
      "I. Vocabulary\n1. Choose one. A. Cat B. Dog C. Bird D. Fish\n2. Complete the sentence.",
    );
    expect(questions).toHaveLength(2);
    expect(questions[0]).toMatchObject({
      section: "I. Vocabulary",
      kind: "SINGLE_CHOICE",
      options: ["A. Cat", "B. Dog", "C. Bird", "D. Fish"],
    });
    expect(questions[0].recognitionConfidence).toBeGreaterThanOrEqual(0.7);
  });

  it("does not turn a numbered vocabulary entry into a question", () => {
    const questions = parseQuestionText(
      "21. Choose the correct answer. A. go B. goes C. went D. gone\n22. set off / set of / (phr. v.): khởi hành, bắt đầu chuyến đi\n23. Complete the sentence with one word.",
    );
    expect(questions.map((question) => question.sourceLabel)).toEqual(["21", "23"]);
  });

  it("marks ambiguous short-answer items for teacher review", () => {
    const questions = parseQuestionText("Câu 1. Viết lại câu sau sao cho nghĩa không đổi.");
    expect(questions).toHaveLength(1);
    expect(questions[0].reviewFlags).toContain("NO_OPTIONS");
    expect(questions[0].recognitionConfidence).toBeGreaterThan(0.5);
  });

  it("recognizes PDF text where a question number is stuck to its sentence", () => {
    const questions = parseQuestionText("4. Build a complete sentence.\n5You should use the words given.");
    expect(questions.map((question) => question.sourceLabel)).toEqual(["4", "5"]);
  });

  it("imports a DOCX exam", async () => {
    const document = new Document({
      sections: [{
        children: [
          new Paragraph("1. Choose the correct word. A. apple B. table C. blue D. run"),
          new Paragraph("2. Write one sentence about your school."),
        ],
      }],
    });
    const buffer = await Packer.toBuffer(document);
    const imported = await inspectExamSource({
      buffer,
      originalname: "unit-test.docx",
      mimetype: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    expect(imported.extension).toBe("docx");
    expect(imported.questions).toHaveLength(2);
  });

  it("imports the structured Excel template with answers and shared Cloze passage inheritance", async () => {
    const buffer = await createExamTemplate();
    const imported = await inspectExamSource({
      buffer,
      originalname: "exam-template.xlsx",
      mimetype: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    expect(imported.extension).toBe("xlsx");
    expect(imported.questions).toHaveLength(6);
    expect(imported.questions[0]).toMatchObject({ answer: "B", points: 1, taskType: "PRONUNCIATION" });
    expect(imported.questions[1].content).toContain("_____");
    // Questions 4, 5, 6 share passage P1 automatically even though only row 4 has passage text!
    expect(imported.questions[3].section).toContain("(4) _____");
    expect(imported.questions[4].section).toBe(imported.questions[3].section);
    expect(imported.questions[5].section).toBe(imported.questions[3].section);
    expect(imported.questions[4].taskType).toBe("CLOZE");
  });

  it("imports edited Excel files with namespace-prefixed OpenXML (x:workbook / x:sheets) without crashing", async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const JSZip = require("jszip") as {
      new (): {
        file: (name: string, content: string) => void;
        generateAsync: (opts: { type: "nodebuffer" }) => Promise<Buffer>;
      };
    };
    const zip = new JSZip();
    zip.file(
      "xl/workbook.xml",
      `<?xml version="1.0" encoding="UTF-8"?>
      <x:workbook xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <x:sheets>
          <x:sheet name="Hướng dẫn sử dụng" sheetId="1" r:id="rId1"/>
          <x:sheet name="Cau hoi" sheetId="2" r:id="rId2"/>
        </x:sheets>
      </x:workbook>`,
    );
    zip.file(
      "xl/_rels/workbook.xml.rels",
      `<?xml version="1.0" encoding="UTF-8"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
        <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="/xl/worksheets/sheet2.xml"/>
      </Relationships>`,
    );
    zip.file(
      "xl/sharedStrings.xml",
      `<?xml version="1.0" encoding="UTF-8"?>
      <x:sst xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="9" uniqueCount="9">
        <x:si><x:t>Câu</x:t></x:si>
        <x:si><x:t>Loại</x:t></x:si>
        <x:si><x:t>Phần</x:t></x:si>
        <x:si><x:t>Nội dung</x:t></x:si>
        <x:si><x:t>A</x:t></x:si>
        <x:si><x:t>B</x:t></x:si>
        <x:si><x:t>C</x:t></x:si>
        <x:si><x:t>D</x:t></x:si>
        <x:si><x:t>Đáp án</x:t></x:si>
      </x:sst>`,
    );
    zip.file(
      "xl/worksheets/sheet1.xml",
      `<?xml version="1.0" encoding="UTF-8"?><x:worksheet xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><x:sheetData><x:row r="1"><x:c r="A1" t="inlineStr"><x:is><x:t>Cột</x:t></x:is></x:c><x:c r="B1" t="inlineStr"><x:is><x:t>Quy định</x:t></x:is></x:c></x:row></x:sheetData></x:worksheet>`,
    );
    zip.file(
      "xl/worksheets/sheet2.xml",
      `<?xml version="1.0" encoding="UTF-8"?>
      <x:worksheet xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <x:sheetData>
          <x:row r="1">
            <x:c r="A1" t="s"><x:v>0</x:v></x:c>
            <x:c r="B1" t="s"><x:v>1</x:v></x:c>
            <x:c r="C1" t="s"><x:v>2</x:v></x:c>
            <x:c r="D1" t="s"><x:v>3</x:v></x:c>
            <x:c r="E1" t="s"><x:v>4</x:v></x:c>
            <x:c r="F1" t="s"><x:v>5</x:v></x:c>
            <x:c r="G1" t="s"><x:v>6</x:v></x:c>
            <x:c r="H1" t="s"><x:v>7</x:v></x:c>
            <x:c r="I1" t="s"><x:v>8</x:v></x:c>
          </x:row>
          <x:row r="2">
            <x:c r="A2"><x:v>1</x:v></x:c>
            <x:c r="B2" t="inlineStr"><x:is><x:t>Trắc nghiệm</x:t></x:is></x:c>
            <x:c r="C2" t="inlineStr"><x:is><x:t>Grammar</x:t></x:is></x:c>
            <x:c r="D2" t="inlineStr"><x:is><x:t>She _____ to school every day.</x:t></x:is></x:c>
            <x:c r="E2" t="inlineStr"><x:is><x:t>go</x:t></x:is></x:c>
            <x:c r="F2" t="inlineStr"><x:is><x:t>goes</x:t></x:is></x:c>
            <x:c r="G2" t="inlineStr"><x:is><x:t>going</x:t></x:is></x:c>
            <x:c r="H2" t="inlineStr"><x:is><x:t>went</x:t></x:is></x:c>
            <x:c r="I2" t="inlineStr"><x:is><x:t>B. goes</x:t></x:is></x:c>
          </x:row>
        </x:sheetData>
      </x:worksheet>`,
    );
    const buffer = await zip.generateAsync({ type: "nodebuffer" });
    const imported = await inspectExamSource({
      buffer,
      originalname: "bright-path-exam-1116-completed.xlsx",
      mimetype: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    expect(imported.extension).toBe("xlsx");
    expect(imported.questions).toHaveLength(1);
    expect(imported.questions[0]).toMatchObject({
      content: "She _____ to school every day.",
      options: ["A. go", "B. goes", "C. going", "D. went"],
      answer: "B",
      taskType: "GRAMMAR",
    });
  });

  it("parses Grade 10 / THPT exam format with sentence arrangement (a, b, c, d, e), cloze/reading passages, and post-THE-END detailed solutions", () => {
    const sampleExamText = `
| SỞ GIÁO DỤC VÀ ĐÀO TẠO HƯNG YÊN ĐỀ MÔ PHỎNG | KỲ THI TUYỂN SINH VÀO LỚP 10 THPT |
Họ và tên: …………………………………………….. Số báo danh: …………………… Mã đề: 924
Mark the letter A, B, C, or D on your answer sheet to indicate the best answer to each of the following questions.
Question 1: He said that he _______ to Ha Long Bay with his classmates the following week.
A. would go B. goes C. will go D. went
Question 2: They didn't recognize the value of these ancient artifacts, _______?
A. didn't they B. do they C. were they D. did they
Mark the letter A, B, C or D on your answer sheet to indicate the best arrangement of the sentences to make a meaningful dialogue in each of the following questions.
Question 3:
To whom it may concern,
a. I would appreciate it if you could replace the item or offer a full refund.
b. However, when I opened the box, the screen of the laptop was cracked.
c. I am writing to complain about a broken laptop I purchased from your store yesterday.
d. I look forward to your prompt response regarding this matter.
e. The packaging appeared intact, so the damage was quite unexpected.
Sincerely,
A. c - b - e - a - d B. c - a - b - e - d C. b - c - e - a - d D. a-c - b- e – d
Read the following announcement/advertisement and mark the letter A, B, C, or D on your answer sheet to indicate the correct option that best fits each of the numbered blanks.
🎤 Shine on Stage: Annual English-Speaking Contest 2026
Are you ready to express (4) ________ and inspire others?
Participants: All students from Grade 6 to Grade 9 are encouraged to participate (5) ________ the contest.
Question 4: A. you B. yours C. yourselves D. your
Question 5: A. at B. for C. on D. in
------ THE END -----
Question 1: He said that he _______ to Ha Long Bay with his classmates the following week.
A. would go B. goes C. will go D. went
Câu tường thuật: "The following week" là biến đổi của "next week" trong tương lai. Động từ gốc là "will go" lùi một thì thành "would go".
Question 2: They didn't recognize the value of these ancient artifacts, _______?
A. didn't they B. do they C. were they D. did they
Vế 1 là phủ định (didn’t) nên câu hỏi đuôi sẽ dùng khẳng định did they.
Question 3:
Đáp án đúng: A (c - b - e - a - d)
Question 4: A. you B. yours C. yourselves D. your
Đáp án C - yourselves
Question 5: A. at B. for C. on D. in
Đáp án D - in
`;
    const questions = parseQuestionText(sampleExamText);
    expect(questions).toHaveLength(5);
    expect(questions[0]).toMatchObject({ sourceLabel: "1", answer: "A" });
    expect(questions[1]).toMatchObject({ sourceLabel: "2", answer: "D" });
    expect(questions[2].answer).toBe("A");
    expect(questions[2].content).toContain("\na. I would appreciate");
    expect(questions[2].content).toContain("\nb. However");
    expect(questions[2].content).toContain("\nc. I am writing");
    expect(questions[3]).toMatchObject({
      sourceLabel: "4",
      answer: "C",
      content: "Chọn phương án đúng cho chỗ trống (4):",
    });
    expect(questions[3].section).toContain("Shine on Stage");
    expect(questions[4]).toMatchObject({
      sourceLabel: "5",
      answer: "D",
    });
  });

  it("runs local OCR for a PNG exam", async () => {
    const linuxFont = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf";
    const windowsFont = "C:/Windows/Fonts/arial.ttf";
    const fontPath = existsSync(linuxFont) ? linuxFont : windowsFont;
    if (existsSync(fontPath)) GlobalFonts.registerFromPath(fontPath, "ExamTest");
    const canvas = createCanvas(1400, 500);
    const context = canvas.getContext("2d");
    context.fillStyle = "white";
    context.fillRect(0, 0, 1400, 500);
    context.fillStyle = "black";
    context.font = "32px ExamTest";
    context.fillText("1. Choose the correct answer. A. cat B. dog C. bird D. fish", 40, 100);
    context.fillText("2. Complete the sentence about your school.", 40, 190);
    const imported = await inspectExamSource({
      buffer: canvas.toBuffer("image/png"),
      originalname: "scan.png",
      mimetype: "image/png",
    });
    expect(imported.extension).toBe("png");
    expect(imported.questions.length).toBeGreaterThanOrEqual(1);
    expect(imported.warnings.join(" ")).toContain("OCR");
  }, 30_000);
});
