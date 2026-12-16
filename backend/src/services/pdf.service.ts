import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import PDFDocument from 'pdfkit';
import type { College, Tournament, Game } from '@prisma/client';

function resolveLogoPath(): string | null {
  const candidates = [
    path.resolve(__dirname, '../../assets/logo.jpg'),
    path.resolve(process.cwd(), 'assets/logo.jpg'),
    path.resolve(process.cwd(), '../frontend/public/images/logo.jpg'),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function formatInstType(type?: string | null): string {
  const map: Record<string, string> = {
    UNIVERSITY: 'University',
    COLLEGE: 'College',
    INSTITUTE: 'Institute',
    POLYTECHNIC: 'Polytechnic',
  };
  return (type && map[type]) || type || 'Educational Institution';
}

export async function generateAuthorisationPdf(params: {
  college: Partial<College>;
  adminName: string;
  adminDesignation: string;
  adminOfficialEmail: string;
  adminPhone: string;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 36, size: 'A4', autoFirstPage: true });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const margin = 36;
    const contentWidth = pageWidth - margin * 2; // 523.28pt on A4
    const gold = '#B68A3E';
    const dark = '#111111';
    const muted = '#525252';
    const border = '#D4D4D4';
    const tint = '#F7F6F3';

    const uniqueCode = crypto.randomBytes(4).toString('hex').toUpperCase();
    const docRef = params.college.id
      ? `GLW-AUTH-${params.college.id.slice(-4).toUpperCase()}-${uniqueCode}`
      : `GLW-AUTH-${new Date().getFullYear()}-${uniqueCode}`;
    const issuedDate = new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    // Top formal black & gold letterhead header
    doc.rect(0, 0, pageWidth, 86).fill('#0B0B0D');
    doc.rect(0, 86, pageWidth, 3).fill(gold);

    const logoPath = resolveLogoPath();
    if (logoPath) {
      try {
        doc.image(logoPath, margin, 14, { fit: [58, 58] });
      } catch {
        // Skip logo if image load fails
      }
    }

    const titleX = logoPath ? margin + 70 : margin;
    doc
      .fillColor('#F3D383')
      .font('Helvetica-Bold')
      .fontSize(16)
      .text('GODLIKE WARRIORS', titleX, 20, { characterSpacing: 1.2 });

    doc
      .fillColor('#D4D4D4')
      .font('Helvetica')
      .fontSize(8.5)
      .text('INSTITUTIONAL GOVERNANCE & TOURNAMENT OPERATIONS (INDIA)', titleX, 40, {
        characterSpacing: 0.6,
      });

    doc
      .fillColor('#A3A3A3')
      .font('Helvetica')
      .fontSize(8)
      .text('Official Campus Admin Authorisation Letter', titleX, 54);

    // Right-aligned header reference metadata
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text(`Ref: ${docRef}`, pageWidth - margin - 170, 24, { width: 170, align: 'right' });
    doc
      .fillColor('#D4D4D4')
      .font('Helvetica')
      .fontSize(8)
      .text('Season: 2027-28', pageWidth - margin - 170, 38, { width: 170, align: 'right' })
      .text(`Issued: ${issuedDate}`, pageWidth - margin - 170, 50, {
        width: 170,
        align: 'right',
      });

    // Document Title Bar
    let y = 104;
    doc
      .fillColor(dark)
      .font('Helvetica-Bold')
      .fontSize(13)
      .text('INSTITUTIONAL AUTHORISATION & CAMPUS ADMIN NOMINATION', margin, y, {
        width: contentWidth,
        align: 'center',
      });
    y += 18;
    doc
      .fillColor(muted)
      .font('Helvetica')
      .fontSize(8.2)
      .text(
        'For Official Institutional Verification • Subject to Digital Personal Data Protection Act, 2023 & GodLike Warriors Charter',
        margin,
        y,
        { width: contentWidth, align: 'center' }
      );
    y += 18;

    // Helper for crisp 2-column legal tables
    const drawSectionHeader = (title: string) => {
      doc.rect(margin, y, contentWidth, 19).fill('#18181B');
      doc
        .fillColor('#F3D383')
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text(title.toUpperCase(), margin + 8, y + 5.5, { characterSpacing: 0.6 });
      y += 19;
    };

    const drawTableRows = (rows: Array<[string, string]>) => {
      const labelW = 165;
      const valW = contentWidth - labelW;

      rows.forEach(([label, rawVal], idx) => {
        const val = rawVal?.trim() ? rawVal.trim() : 'Not provided';
        doc.font('Helvetica').fontSize(8.5);
        const valHeight = doc.heightOfString(val, { width: valW - 16 });
        const rowH = Math.max(18, Math.ceil(valHeight) + 9);

        if (idx % 2 === 0) {
          doc.rect(margin, y, contentWidth, rowH).fill(tint);
        } else {
          doc.rect(margin, y, contentWidth, rowH).fill('#FFFFFF');
        }

        doc
          .lineWidth(0.5)
          .strokeColor(border)
          .rect(margin, y, contentWidth, rowH)
          .stroke();

        doc
          .moveTo(margin + labelW, y)
          .lineTo(margin + labelW, y + rowH)
          .stroke();

        doc
          .fillColor(muted)
          .font('Helvetica-Bold')
          .fontSize(8)
          .text(label, margin + 8, y + 5.5, { width: labelW - 14 });

        doc
          .fillColor(dark)
          .font('Helvetica')
          .fontSize(8.5)
          .text(val, margin + labelW + 8, y + 5.5, { width: valW - 16 });

        y += rowH;
      });
    };

    // Section 1: Institution Particulars
    drawSectionHeader('Section 1 — Institution Particulars');
    const addrParts = [
      params.college.address,
      params.college.city,
      params.college.state,
      params.college.pinCode ? `PIN ${params.college.pinCode}` : '',
    ]
      .filter(Boolean)
      .join(', ');

    const instRows: Array<[string, string]> = [
      ['Institution Name', params.college.name || 'Not provided'],
      [
        'Category & Affiliation',
        `${formatInstType(params.college.type)} — Affiliated to ${params.college.affiliatedUniversity || 'Not provided'}`,
      ],
      ['Registration / AISHE No.', params.college.registrationNumber || 'Not specified'],
      ['Registered Campus Address', addrParts || 'Not provided'],
      [
        'Official Website & Domain',
        `${params.college.officialWebsite || 'N/A'}   |   @${params.college.officialEmailDomain || 'N/A'}`,
      ],
      [
        'Head of Institution',
        `${params.college.principalName || 'Not provided'} (${params.college.principalContact || 'Contact N/A'})`,
      ],
    ];

    if (params.college.facultyAdvisorName || params.college.facultyAdvisorContact) {
      instRows.push([
        'Faculty Advisor',
        `${params.college.facultyAdvisorName || 'N/A'} (${params.college.facultyAdvisorContact || 'Contact N/A'})`,
      ]);
    }
    drawTableRows(instRows);
    y += 12;

    // Section 2: Nominated Campus Admin
    drawSectionHeader('Section 2 — Nominated Institutional Representative (Campus Admin)');
    drawTableRows([
      ['Full Legal Name', params.adminName || 'Not provided'],
      ['Official Designation', params.adminDesignation || 'Campus Esports Coordinator'],
      ['Official Institutional Email', params.adminOfficialEmail || 'Not provided'],
      ['Contact Number', params.adminPhone || 'Not provided'],
    ]);
    y += 12;

    // Section 3: Legal Undertakings & Scope of Authority
    drawSectionHeader('Section 3 — Terms of Authorisation & Legal Undertakings');
    const clauses = [
      [
        '3.1 Grant of Authority:',
        'The Head of Institution hereby designates and authorises the individual named in Section 2 to represent the Institution as its verified Campus Admin on the GodLike Warriors competitive platform for the 2027-28 season.',
      ],
      [
        '3.2 Student Eligibility & Roster Governance:',
        'The Nominated Representative is authorised to verify student enrolment documents, approve campus teams, and enter bonafide student rosters into official Campus, City, State, and National tournaments.',
      ],
      [
        '3.3 Data Privacy (DPDP Act, 2023):',
        'Student government IDs, institutional IDs, and guardian consent forms constitute personal data under the Digital Personal Data Protection Act, 2023. Such documents shall be inspected strictly for verification, never shared with third parties, and safeguarded with confidentiality.',
      ],
      [
        '3.4 Integrity & Revocation:',
        'The Institution affirms adherence to the GodLike Warriors Fair Play Code. Submission of falsified credentials may result in disqualification. This authorisation may be revoked or reassigned at any time via written notice on official letterhead.',
      ],
    ];

    const clauseBoxTop = y;
    const clauseTextPadding = 8;
    let clauseCursorY = y + 7;

    // Measure height first to draw crisp outer border
    let totalClausesH = 12;
    clauses.forEach(([heading, body]) => {
      doc.font('Helvetica').fontSize(8);
      const h = doc.heightOfString(`${heading} ${body}`, { width: contentWidth - 18 });
      totalClausesH += h + 4.5;
    });

    doc.rect(margin, clauseBoxTop, contentWidth, totalClausesH).fill('#FFFFFF');
    doc
      .lineWidth(0.5)
      .strokeColor(border)
      .rect(margin, clauseBoxTop, contentWidth, totalClausesH)
      .stroke();

    clauses.forEach(([heading, body]) => {
      doc
        .fillColor(dark)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text(`${heading} `, margin + clauseTextPadding, clauseCursorY, {
          width: contentWidth - 16,
          continued: true,
        })
        .fillColor('#262626')
        .font('Helvetica')
        .fontSize(8)
        .text(body, { lineGap: 1.5 });
      clauseCursorY = doc.y + 4;
    });

    y = clauseBoxTop + totalClausesH + 14;

    // Section 4: Execution, Signatures & Official Seal
    drawSectionHeader('Section 4 — Execution, Signatures & Institutional Seal');
    const boxGap = 14;
    const boxW = (contentWidth - boxGap) / 2;
    const boxH = 112;
    const leftX = margin;
    const rightX = margin + boxW + boxGap;

    // Left Box: Principal / Head of Institution + Official Rubber Seal area
    doc.lineWidth(0.6).strokeColor(border).rect(leftX, y, boxW, boxH).stroke();
    doc
      .fillColor(dark)
      .font('Helvetica-Bold')
      .fontSize(8)
      .text('FOR & ON BEHALF OF THE INSTITUTION', leftX + 10, y + 8);
    doc
      .moveTo(leftX + 10, y + 50)
      .lineTo(leftX + boxW - 10, y + 50)
      .lineWidth(0.6)
      .strokeColor('#737373')
      .stroke();
    doc
      .fillColor(muted)
      .font('Helvetica')
      .fontSize(7.5)
      .text('Signature of Principal / Director / Registrar', leftX + 10, y + 54);
    doc.text(`Name: ${params.college.principalName || '________________________'}`, leftX + 10, y + 67);
    doc.text('Date & Official Rubber Stamp / Seal Required Below:', leftX + 10, y + 79);

    doc
      .save()
      .dash(2.5, { space: 2 })
      .lineWidth(0.5)
      .strokeColor(gold)
      .rect(leftX + 10, y + 91, boxW - 20, 15)
      .stroke()
      .restore();
    doc
      .fillColor('#9A722A')
      .font('Helvetica-Oblique')
      .fontSize(6.8)
      .text('AFFIX INSTITUTIONAL SEAL & SIGN ABOVE BEFORE SCANNING', leftX + 12, y + 95.5, {
        width: boxW - 24,
        align: 'center',
      });

    // Right Box: Nominated Campus Admin Acceptance
    doc.lineWidth(0.6).strokeColor(border).rect(rightX, y, boxW, boxH).stroke();
    doc
      .fillColor(dark)
      .font('Helvetica-Bold')
      .fontSize(8)
      .text('ACCEPTANCE BY NOMINATED CAMPUS ADMIN', rightX + 10, y + 8);
    doc
      .moveTo(rightX + 10, y + 50)
      .lineTo(rightX + boxW - 10, y + 50)
      .lineWidth(0.6)
      .strokeColor('#737373')
      .stroke();
    doc
      .fillColor(muted)
      .font('Helvetica')
      .fontSize(7.5)
      .text('Signature of Nominated Representative', rightX + 10, y + 54);
    doc.text(`Name: ${params.adminName || '________________________'}`, rightX + 10, y + 67);
    doc.text(`Designation: ${params.adminDesignation || 'Campus Coordinator'}`, rightX + 10, y + 79);
    doc.text('Place & Date: ______________________________', rightX + 10, y + 94);

    // Bottom legal footer anchored strictly inside printable margin so page 2 never spills
    const footerY = doc.page.height - 50;
    doc
      .moveTo(margin, footerY - 6)
      .lineTo(pageWidth - margin, footerY - 6)
      .lineWidth(0.5)
      .strokeColor(border)
      .stroke();
    doc
      .fillColor(muted)
      .font('Helvetica')
      .fontSize(7)
      .text(
        `GodLike Warriors • Competitive Operations & Institutional Governance | Ref: ${docRef} | Any unverified alteration voids this form.`,
        margin,
        footerY,
        { width: contentWidth, align: 'center', lineBreak: false }
      );

    doc.end();
  });
}

export function generateCalendarIcs(tournaments: (Tournament & { game: Game })[]): string {
  const formatDate = (d: Date) =>
    d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//GodLike Warriors India//Season Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (const t of tournaments) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:tournament-${t.id}@godlikewarriors.in`);
    lines.push(`DTSTAMP:${formatDate(new Date())}`);
    lines.push(`DTSTART:${formatDate(new Date(t.startDate))}`);
    lines.push(`DTEND:${formatDate(new Date(t.endDate))}`);
    lines.push(`SUMMARY:${t.name} [${t.game.shortCode} - ${t.level}]`);
    lines.push(
      `DESCRIPTION:Level: ${t.level} | Type: ${t.type} | Format: ${t.format} | Registration Ends: ${new Date(t.registrationEnd).toISOString()}`
    );
    lines.push(`LOCATION:${t.venueOrOnline}${t.city ? ` (${t.city}, ${t.state ?? ''})` : ''}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
