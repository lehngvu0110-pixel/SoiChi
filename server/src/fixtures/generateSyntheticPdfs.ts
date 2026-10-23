import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import fs from 'fs';
import path from 'path';

export async function generateSyntheticPdfs(outputDir: string) {
  await fs.promises.mkdir(outputDir, { recursive: true });

  // 1. SCENARIO A: ABC Tech Price Increase
  const docA = await PDFDocument.create();
  const pageA = docA.addPage([595.28, 841.89]); // A4
  const fontHelvetica = await docA.embedFont(StandardFonts.Helvetica);
  const fontHelveticaBold = await docA.embedFont(StandardFonts.HelveticaBold);

  // Header
  pageA.drawText('CONG TY CO PHAN CONG NGHE ABC TECH', {
    x: 50,
    y: 780,
    size: 14,
    font: fontHelveticaBold,
    color: rgb(0.06, 0.09, 0.16),
  });
  pageA.drawText('Dia chi: So 18 Pho Duy Tan, Cau Giay, Ha Noi | MST: 0108998877', {
    x: 50,
    y: 762,
    size: 10,
    font: fontHelvetica,
    color: rgb(0.3, 0.35, 0.4),
  });

  pageA.drawRectangle({
    x: 50,
    y: 748,
    width: 495,
    height: 1,
    color: rgb(0.8, 0.85, 0.9),
  });

  pageA.drawText('BAO GIA KIEM DON DAT HANG', {
    x: 180,
    y: 715,
    size: 16,
    font: fontHelveticaBold,
    color: rgb(0.05, 0.58, 0.53),
  });
  pageA.drawText('So: BG-2026-0318-ABC   |   Ngay lap: 2026-03-18', {
    x: 175,
    y: 695,
    size: 10,
    font: fontHelvetica,
    color: rgb(0.3, 0.35, 0.4),
  });

  // Customer info
  pageA.drawText('Don vi mua hang: Cong ty TNHH Doanh Nghiep Viet', {
    x: 50,
    y: 660,
    size: 10,
    font: fontHelveticaBold,
  });
  pageA.drawText('Ma so thue: 0109998888   |   Dai dien: Nguyen Van A', {
    x: 50,
    y: 645,
    size: 10,
    font: fontHelvetica,
  });

  // Table header
  pageA.drawRectangle({
    x: 50,
    y: 605,
    width: 495,
    height: 25,
    color: rgb(0.95, 0.97, 0.98),
  });
  pageA.drawText('STT', { x: 55, y: 613, size: 9, font: fontHelveticaBold });
  pageA.drawText('Ten hang hoa / Dich vu', { x: 90, y: 613, size: 9, font: fontHelveticaBold });
  pageA.drawText('DVT', { x: 290, y: 613, size: 9, font: fontHelveticaBold });
  pageA.drawText('SL', { x: 340, y: 613, size: 9, font: fontHelveticaBold });
  pageA.drawText('Don gia (VND)', { x: 380, y: 613, size: 9, font: fontHelveticaBold });
  pageA.drawText('Thanh tien (VND)', { x: 460, y: 613, size: 9, font: fontHelveticaBold });

  // Table row
  pageA.drawText('01', { x: 55, y: 585, size: 9, font: fontHelvetica });
  pageA.drawText('Thiet bi mang Switch X100 Network Device', { x: 90, y: 585, size: 9, font: fontHelveticaBold });
  pageA.drawText('(Ma SKU: X100-NET - Quy cach: 1 cai/hop)', { x: 90, y: 572, size: 8, font: fontHelvetica, color: rgb(0.4, 0.4, 0.4) });
  pageA.drawText('cai', { x: 290, y: 585, size: 9, font: fontHelvetica });
  pageA.drawText('20', { x: 340, y: 585, size: 9, font: fontHelveticaBold });
  pageA.drawText('638,000', { x: 385, y: 585, size: 9, font: fontHelveticaBold });
  pageA.drawText('12,760,000', { x: 465, y: 585, size: 9, font: fontHelveticaBold });

  // Summary box
  pageA.drawRectangle({
    x: 320,
    y: 470,
    width: 225,
    height: 80,
    color: rgb(0.98, 0.98, 0.99),
    borderColor: rgb(0.85, 0.88, 0.92),
    borderWidth: 1,
  });

  pageA.drawText('Cong tien hang (Chua VAT):', { x: 330, y: 530, size: 9, font: fontHelvetica });
  pageA.drawText('12,760,000 VND', { x: 450, y: 530, size: 9, font: fontHelveticaBold });

  pageA.drawText('Thue GTGT (VAT 10%):', { x: 330, y: 508, size: 9, font: fontHelvetica });
  pageA.drawText('1,276,000 VND', { x: 450, y: 508, size: 9, font: fontHelveticaBold });

  pageA.drawText('TONG CONG THANH TOAN:', { x: 330, y: 485, size: 9, font: fontHelveticaBold, color: rgb(0.05, 0.58, 0.53) });
  pageA.drawText('14,036,000 VND', { x: 450, y: 485, size: 9, font: fontHelveticaBold, color: rgb(0.05, 0.58, 0.53) });

  pageA.drawText('* Dieu khoan thanh toan: Trong vong 7 ngay ke tu ngay giao hang.', {
    x: 50,
    y: 440,
    size: 9,
    font: fontHelvetica,
    color: rgb(0.3, 0.35, 0.4),
  });
  pageA.drawText('* Han chot thanh toan du kien: 2026-03-25', {
    x: 50,
    y: 425,
    size: 9,
    font: fontHelveticaBold,
    color: rgb(0.2, 0.25, 0.3),
  });

  const pdfBytesA = await docA.save();
  await fs.promises.writeFile(path.join(outputDir, 'scenario-a-abc-tech.pdf'), pdfBytesA);

  // 2. SCENARIO B: Packaging Normalization
  const docB = await PDFDocument.create();
  const pageB = docB.addPage([595.28, 841.89]);

  pageB.drawText('CONG TY TNHH VAN PHONG PHAM SAO MAI', {
    x: 50,
    y: 780,
    size: 14,
    font: fontHelveticaBold,
    color: rgb(0.06, 0.09, 0.16),
  });
  pageB.drawText('Dia chi: 45 Trieu Viet Vuong, Hai Ba Trung, Ha Noi | MST: 0106655443', {
    x: 50,
    y: 762,
    size: 10,
    font: fontHelvetica,
    color: rgb(0.3, 0.35, 0.4),
  });

  pageB.drawRectangle({
    x: 50,
    y: 748,
    width: 495,
    height: 1,
    color: rgb(0.8, 0.85, 0.9),
  });

  pageB.drawText('HOA DON GIA TRI GIA TANG', {
    x: 190,
    y: 715,
    size: 16,
    font: fontHelveticaBold,
    color: rgb(0.05, 0.58, 0.53),
  });
  pageB.drawText('So: HD-2026-0145-VPP   |   Ngay: 2026-03-20', {
    x: 185,
    y: 695,
    size: 10,
    font: fontHelvetica,
    color: rgb(0.3, 0.35, 0.4),
  });

  pageB.drawRectangle({
    x: 50,
    y: 605,
    width: 495,
    height: 25,
    color: rgb(0.95, 0.97, 0.98),
  });
  pageB.drawText('STT', { x: 55, y: 613, size: 9, font: fontHelveticaBold });
  pageB.drawText('Ten hang hoa / Dich vu', { x: 90, y: 613, size: 9, font: fontHelveticaBold });
  pageB.drawText('DVT', { x: 290, y: 613, size: 9, font: fontHelveticaBold });
  pageB.drawText('SL', { x: 340, y: 613, size: 9, font: fontHelveticaBold });
  pageB.drawText('Don gia (VND)', { x: 380, y: 613, size: 9, font: fontHelveticaBold });
  pageB.drawText('Thanh tien (VND)', { x: 460, y: 613, size: 9, font: fontHelveticaBold });

  pageB.drawText('01', { x: 55, y: 585, size: 9, font: fontHelvetica });
  pageB.drawText('Giay in A4 Double A 70gsm', { x: 90, y: 585, size: 9, font: fontHelveticaBold });
  pageB.drawText('(Quy cach moi: Thung 12 ream - SKU: DA-A4-70)', { x: 90, y: 572, size: 8, font: fontHelvetica, color: rgb(0.4, 0.4, 0.4) });
  pageB.drawText('thung', { x: 290, y: 585, size: 9, font: fontHelvetica });
  pageB.drawText('10', { x: 340, y: 585, size: 9, font: fontHelveticaBold });
  pageB.drawText('600,000', { x: 385, y: 585, size: 9, font: fontHelveticaBold });
  pageB.drawText('6,000,000', { x: 465, y: 585, size: 9, font: fontHelveticaBold });

  pageB.drawRectangle({
    x: 320,
    y: 470,
    width: 225,
    height: 80,
    color: rgb(0.98, 0.98, 0.99),
    borderColor: rgb(0.85, 0.88, 0.92),
    borderWidth: 1,
  });

  pageB.drawText('Cong tien hang (Chua VAT):', { x: 330, y: 530, size: 9, font: fontHelvetica });
  pageB.drawText('6,000,000 VND', { x: 450, y: 530, size: 9, font: fontHelveticaBold });

  pageB.drawText('Thue GTGT (VAT 8%):', { x: 330, y: 508, size: 9, font: fontHelvetica });
  pageB.drawText('480,000 VND', { x: 450, y: 508, size: 9, font: fontHelveticaBold });

  pageB.drawText('TONG CONG THANH TOAN:', { x: 330, y: 485, size: 9, font: fontHelveticaBold, color: rgb(0.05, 0.58, 0.53) });
  pageB.drawText('6,480,000 VND', { x: 450, y: 485, size: 9, font: fontHelveticaBold, color: rgb(0.05, 0.58, 0.53) });

  const pdfBytesB = await docB.save();
  await fs.promises.writeFile(path.join(outputDir, 'scenario-b-packaging-norm.pdf'), pdfBytesB);

  // 3. SCENARIO C: Duplicate Invoice
  const docC = await PDFDocument.create();
  const pageC = docC.addPage([595.28, 841.89]);

  pageC.drawText('CONG TY CO PHAN CONG NGHE ABC TECH', {
    x: 50,
    y: 780,
    size: 14,
    font: fontHelveticaBold,
    color: rgb(0.06, 0.09, 0.16),
  });
  pageC.drawText('MST: 0108998877   |   Dia chi: So 18 Pho Duy Tan, Cau Giay, Ha Noi', {
    x: 50,
    y: 762,
    size: 10,
    font: fontHelvetica,
  });

  pageC.drawText('HOA DON GIA TRI GIA TANG (BAN SAO KEM THEO)', {
    x: 140,
    y: 715,
    size: 14,
    font: fontHelveticaBold,
    color: rgb(0.85, 0.2, 0.2),
  });
  pageC.drawText('So: BG-2026-0318-ABC   |   Ky hieu: 1C26TAA   |   Ngay: 2026-03-18', {
    x: 135,
    y: 695,
    size: 10,
    font: fontHelvetica,
  });

  pageC.drawText('CANH BAO DOI SOAT: So chung tu nay da duoc nhap tren he thong.', {
    x: 50,
    y: 640,
    size: 10,
    font: fontHelveticaBold,
    color: rgb(0.85, 0.2, 0.2),
  });
  pageC.drawText('Tong thanh toan: 14,036,000 VND (Trung khop hoan toan so tien va MST)', {
    x: 50,
    y: 620,
    size: 10,
    font: fontHelvetica,
  });

  const pdfBytesC = await docC.save();
  await fs.promises.writeFile(path.join(outputDir, 'scenario-c-duplicate-invoice.pdf'), pdfBytesC);

  console.log('Successfully generated synthetic PDFs in', outputDir);
}
