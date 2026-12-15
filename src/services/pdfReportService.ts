import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  analyzeNutrientGaps,
  round1,
  summarizeDailyEntries,
} from './nutritionEngine';
import { getPastIsoDates } from './storageService';
import {
  ActivityLevel,
  DailyTotals,
  FoodItem,
  LoggedFoodEntry,
  MealType,
  NutrientGapItem,
  NutritionTargets,
  PackagedProductData,
  ProductComparisonAnalysis,
  UserProfile,
} from '../types/nutrition';

export interface WeeklyReportOptions {
  days: 7 | 14;
  includeMealLog: boolean;
  includeAllergenFlags: boolean;
  clinicalNotes: string;
}

export interface WeeklyReportPayload {
  email: string;
  profile: UserProfile;
  targets: NutritionTargets;
  allLogs: LoggedFoodEntry[];
  waterLogs: Record<string, number>;
  foodPool: FoodItem[];
  options: WeeklyReportOptions;
}

export interface WeeklyReportPreviewStats {
  startDate: string;
  endDate: string;
  dateRangeLabel: string;
  totalDays: number;
  activeDays: number;
  totalEntries: number;
  avgTotals: DailyTotals;
  gaps: NutrientGapItem[];
  gapCount: number;
  warningCount: number;
  unverifiedCount: number;
}

const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  sedentary: 'Sedentary',
  lightly_active: 'Lightly Active',
  moderately_active: 'Moderately Active',
  very_active: 'Very Active',
  extra_active: 'Extra Active',
};

const MEAL_ORDER: MealType[] = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

function formatShortDate(iso: string): string {
  const dt = new Date(`${iso}T12:00:00`);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDayColumn(iso: string): string {
  const dt = new Date(`${iso}T12:00:00`);
  return dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function getLastTableY(doc: jsPDF, fallback: number): number {
  const withTable = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return withTable.lastAutoTable?.finalY ?? fallback;
}

function sanitizePdfText(value: string): string {
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022|\u00B7/g, '|')
    .replace(/[^\x20-\x7E\n]/g, ' ')
    .replace(/\s+\n/g, '\n')
    .trim();
}

export function computeWeeklyReportStats(
  profile: UserProfile,
  targets: NutritionTargets,
  allLogs: LoggedFoodEntry[],
  waterLogs: Record<string, number>,
  foodPool: FoodItem[],
  days: 7 | 14
): WeeklyReportPreviewStats {
  const dates = getPastIsoDates(days);
  const startDate = dates[0];
  const endDate = dates[dates.length - 1];
  const periodLogs = allLogs.filter((l) => dates.includes(l.date));
  const activeDays = dates.filter((d) => periodLogs.some((l) => l.date === d)).length;
  const divisor = Math.max(1, activeDays);

  const sum = summarizeDailyEntries(periodLogs, 0);
  const totalWater = dates.reduce((acc, d) => acc + (waterLogs[d] || 0), 0);
  const waterDays = dates.filter((d) => (waterLogs[d] || 0) > 0 || periodLogs.some((l) => l.date === d)).length;
  const waterDivisor = Math.max(1, waterDays);

  const avgTotals: DailyTotals = {
    calories: Math.round(sum.calories / divisor),
    proteinG: round1(sum.proteinG / divisor),
    carbsG: round1(sum.carbsG / divisor),
    fatG: round1(sum.fatG / divisor),
    fiberG: round1(sum.fiberG / divisor),
    ironMg: round1(sum.ironMg / divisor),
    calciumMg: round1(sum.calciumMg / divisor),
    vitaminB12Mcg: round1(sum.vitaminB12Mcg / divisor),
    vitaminDMcg: round1(sum.vitaminDMcg / divisor),
    potassiumMg: round1(sum.potassiumMg / divisor),
    vitaminCMg: round1(sum.vitaminCMg / divisor),
    waterMl: Math.round(totalWater / waterDivisor),
    entryCount: periodLogs.length,
  };

  const gaps = analyzeNutrientGaps(avgTotals, targets, profile, foodPool);
  const gapCount = gaps.filter((g) => g.status === 'Dietary Intake Gap').length;
  const warningCount = periodLogs.filter((l) => l.allergenStatus === 'warning').length;
  const unverifiedCount = periodLogs.filter((l) => l.allergenStatus === 'unverified').length;

  return {
    startDate,
    endDate,
    dateRangeLabel: `${formatShortDate(startDate)} - ${formatShortDate(endDate)}`,
    totalDays: days,
    activeDays,
    totalEntries: periodLogs.length,
    avgTotals,
    gaps,
    gapCount,
    warningCount,
    unverifiedCount,
  };
}

export function generateWeeklyNutritionPdf(payload: WeeklyReportPayload): string {
  const { email, profile, targets, allLogs, waterLogs, foodPool, options } = payload;
  const stats = computeWeeklyReportStats(
    profile,
    targets,
    allLogs,
    waterLogs,
    foodPool,
    options.days
  );

  const dates = getPastIsoDates(options.days);
  const periodLogs = allLogs
    .filter((l) => dates.includes(l.date))
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return MEAL_ORDER.indexOf(a.mealType) - MEAL_ORDER.indexOf(b.mealType);
    });

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  const ensureSpace = (currentY: number, neededHeight: number): number => {
    if (currentY + neededHeight > pageHeight - 20) {
      doc.addPage();
      return 18;
    }
    return currentY;
  };

  const drawSectionHeading = (title: string, y: number): number => {
    const nextY = ensureSpace(y, 14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(24, 24, 27); // Dark Charcoal #18181B
    doc.text(title, margin, nextY);
    doc.setDrawColor(228, 228, 231); // Border #E4E4E7
    doc.setLineWidth(0.35);
    doc.line(margin, nextY + 2, pageWidth - margin, nextY + 2);
    return nextY + 6.5;
  };

  // --- Header Banner ---
  doc.setFillColor(249, 115, 96); // Primary Coral #F97360
  doc.rect(0, 0, pageWidth, 4.5, 'F');

  doc.setFillColor(250, 250, 249); // Warm White #FAFAF9
  doc.rect(0, 4.5, pageWidth, 25.5, 'F');
  doc.setDrawColor(228, 228, 231); // Border #E4E4E7
  doc.setLineWidth(0.3);
  doc.line(0, 30, pageWidth, 30);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(24, 24, 27);
  doc.text(
    options.days === 14 ? '14-Day Clinical Nutrition Summary' : 'Weekly Nutrition Summary Report',
    margin,
    14.5
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91); // Secondary #52525B
  doc.text(
    'Prepared for Physician / Registered Dietitian Consultation  |  Nutrition Fact Analyzer',
    margin,
    20
  );
  doc.text(
    `Reporting Window: ${stats.dateRangeLabel}  (${stats.activeDays} of ${stats.totalDays} days logged)`,
    margin,
    25.2
  );

  // Right-aligned generated date
  const generatedLabel = `Generated: ${new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })}`;
  doc.setFontSize(8);
  doc.setTextColor(113, 113, 122); // Muted #71717A
  doc.text(generatedLabel, pageWidth - margin, 14.5, { align: 'right' });
  doc.text(`Patient: ${sanitizePdfText(profile.name)}`, pageWidth - margin, 20, { align: 'right' });

  let y = 37;

  // --- Section 1: Patient Profile & Metabolic Calibration ---
  y = drawSectionHeading('1. Patient Profile & Metabolic Calibration', y);

  const profileRows: Array<[string, string, string, string]> = [
    ['Patient Name', sanitizePdfText(profile.name), 'Account Email', sanitizePdfText(email)],
    [
      'Age / Gender',
      `${profile.age} yrs / ${profile.gender.charAt(0).toUpperCase() + profile.gender.slice(1)}`,
      'Height / Weight',
      `${profile.heightCm} cm / ${profile.weightKg} kg`,
    ],
    [
      'BMI',
      `${targets.bmi} (${targets.bmiCategory})`,
      'BMR / TDEE',
      `${targets.bmr} / ${targets.tdee} kcal/day`,
    ],
    [
      'Activity Level',
      ACTIVITY_LABELS[profile.activityLevel] || profile.activityLevel,
      'Fitness Goal',
      sanitizePdfText(profile.fitnessGoal),
    ],
    [
      'Dietary Preference',
      sanitizePdfText(profile.dietaryPreference),
      'Daily Targets',
      `${targets.calories} kcal | ${targets.proteinG}g P | ${targets.carbsG}g C | ${targets.fatG}g F`,
    ],
    [
      'Active Allergies',
      profile.allergies.length > 0 ? sanitizePdfText(profile.allergies.join(', ')) : 'None recorded',
      'Hydration Target',
      `${targets.waterMl.toLocaleString()} ml/day  |  Fiber: ${targets.fiberG}g/day`,
    ],
  ];

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.4,
      lineColor: [228, 228, 231],
      lineWidth: 0.25,
      textColor: [39, 39, 42],
    },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [250, 250, 249], cellWidth: 32, textColor: [82, 82, 91] },
      1: { cellWidth: (contentWidth - 64) / 2 },
      2: { fontStyle: 'bold', fillColor: [250, 250, 249], cellWidth: 32, textColor: [82, 82, 91] },
      3: { cellWidth: (contentWidth - 64) / 2 },
    },
    body: profileRows,
    didParseCell: (hookData) => {
      if (
        hookData.section === 'body' &&
        hookData.row.index === 5 &&
        hookData.column.index === 1 &&
        profile.allergies.length > 0
      ) {
        hookData.cell.styles.textColor = [185, 28, 28];
        hookData.cell.styles.fontStyle = 'bold';
      }
    },
  });

  y = getLastTableY(doc, y + 36) + 6;

  // Optional Patient Notes Box
  const trimmedNotes = sanitizePdfText(options.clinicalNotes);
  if (trimmedNotes) {
    const wrappedNotes = doc.splitTextToSize(trimmedNotes, contentWidth - 8);
    const boxHeight = Math.max(14, wrappedNotes.length * 4 + 9);
    y = ensureSpace(y, boxHeight + 4);
    doc.setFillColor(255, 241, 238); // Light Coral #FFF1EE
    doc.setDrawColor(251, 139, 118); // Secondary Coral #FB8B76
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, y, contentWidth, boxHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(232, 93, 79); // Dark Coral #E85D4F
    doc.text('Patient Notes & Questions for Consultation:', margin + 4, y + 5.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(39, 39, 42);
    doc.text(wrappedNotes, margin + 4, y + 9.8);
    y += boxHeight + 6;
  }

  // --- Section 2: Executive Period Summary Cards ---
  y = drawSectionHeading(`2. ${options.days}-Day Executive Summary & Target Adherence`, y);
  y = ensureSpace(y, 26);

  const calPct = Math.round((stats.avgTotals.calories / Math.max(1, targets.calories)) * 100);
  const protPct = Math.round((stats.avgTotals.proteinG / Math.max(1, targets.proteinG)) * 100);
  const fiberPct = Math.round((stats.avgTotals.fiberG / Math.max(1, targets.fiberG)) * 100);
  const waterPct = Math.round((stats.avgTotals.waterMl / Math.max(1, targets.waterMl)) * 100);

  const macroKcalSum = Math.max(
    1,
    stats.avgTotals.proteinG * 4 + stats.avgTotals.carbsG * 4 + stats.avgTotals.fatG * 9
  );
  const pSplit = Math.round(((stats.avgTotals.proteinG * 4) / macroKcalSum) * 100);
  const cSplit = Math.round(((stats.avgTotals.carbsG * 4) / macroKcalSum) * 100);
  const fSplit = Math.max(0, 100 - pSplit - cSplit);

  const cards = [
    {
      label: 'Avg Daily Energy',
      value: `${stats.avgTotals.calories.toLocaleString()} kcal`,
      sub: `${calPct}% of ${targets.calories.toLocaleString()} kcal goal`,
    },
    {
      label: 'Avg Daily Protein',
      value: `${stats.avgTotals.proteinG} g`,
      sub: `${protPct}% of ${targets.proteinG}g target`,
    },
    {
      label: 'Macro Split / Fiber',
      value: `${pSplit}% P / ${cSplit}% C / ${fSplit}% F`,
      sub: `Fiber avg: ${stats.avgTotals.fiberG}g (${fiberPct}%)`,
    },
    {
      label: 'Avg Daily Hydration',
      value: `${stats.avgTotals.waterMl.toLocaleString()} ml`,
      sub: `${waterPct}% of ${targets.waterMl.toLocaleString()} ml target`,
    },
  ];

  const cardGap = 3;
  const cardWidth = (contentWidth - cardGap * 3) / 4;
  const cardHeight = 20;

  cards.forEach((card, idx) => {
    const cx = margin + idx * (cardWidth + cardGap);
    doc.setFillColor(250, 250, 249);
    doc.setDrawColor(228, 228, 231);
    doc.setLineWidth(0.3);
    doc.roundedRect(cx, y, cardWidth, cardHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(113, 113, 122);
    doc.text(card.label, cx + 3, y + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(24, 24, 27);
    doc.text(card.value, cx + 3, y + 11.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(82, 82, 91);
    doc.text(card.sub, cx + 3, y + 16.8);
  });

  y += cardHeight + 4;

  if (options.includeAllergenFlags) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(82, 82, 91);
    const safetyLine =
      `Logging & Allergen Audit: ${stats.totalEntries} entries logged across ${stats.activeDays} active days | ` +
      `${stats.warningCount} allergen warning(s) | ${stats.unverifiedCount} unverified visual/incomplete-ingredient item(s) | ` +
      `${stats.gapCount} nutrient intake gap(s) below 70% RDA.`;
    doc.text(safetyLine, margin, y + 2.5);
    y += 7;
  } else {
    y += 2;
  }

  // --- Section 3: Day-by-Day Intake Breakdown ---
  y = drawSectionHeading(`3. Day-by-Day Intake Breakdown (${options.days} Days)`, y);

  const dailyRows = dates.map((iso) => {
    const dayLogs = periodLogs.filter((l) => l.date === iso);
    const dayTotals = summarizeDailyEntries(dayLogs, waterLogs[iso] || 0);
    const diff = dayTotals.calories - targets.calories;
    const diffStr = dayLogs.length === 0 ? '-' : `${diff >= 0 ? '+' : ''}${diff}`;
    return [
      formatDayColumn(iso),
      String(dayLogs.length),
      dayLogs.length === 0 ? '-' : `${dayTotals.calories}`,
      diffStr,
      dayLogs.length === 0 ? '-' : `${dayTotals.proteinG}`,
      dayLogs.length === 0 ? '-' : `${dayTotals.carbsG}`,
      dayLogs.length === 0 ? '-' : `${dayTotals.fatG}`,
      dayLogs.length === 0 ? '-' : `${dayTotals.fiberG}`,
      dayTotals.waterMl > 0 ? `${dayTotals.waterMl}` : '-',
    ];
  });

  const avgDiff = stats.avgTotals.calories - targets.calories;
  dailyRows.push([
    'Active-Day Average',
    round1(stats.totalEntries / Math.max(1, stats.activeDays)).toString(),
    `${stats.avgTotals.calories}`,
    `${avgDiff >= 0 ? '+' : ''}${avgDiff}`,
    `${stats.avgTotals.proteinG}`,
    `${stats.avgTotals.carbsG}`,
    `${stats.avgTotals.fatG}`,
    `${stats.avgTotals.fiberG}`,
    `${stats.avgTotals.waterMl}`,
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'striped',
    head: [['Date', 'Items', 'Calories', 'vs Target', 'Protein (g)', 'Carbs (g)', 'Fat (g)', 'Fiber (g)', 'Water (ml)']],
    body: dailyRows,
    headStyles: {
      fillColor: [24, 24, 27], // Dark Charcoal #18181B
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'right',
    },
    styles: {
      font: 'helvetica',
      fontSize: 7.6,
      cellPadding: 2.1,
      halign: 'right',
      textColor: [39, 39, 42],
    },
    columnStyles: {
      0: { halign: 'left', cellWidth: 32 },
      1: { cellWidth: 13 },
    },
    didParseCell: (hookData) => {
      if (hookData.section === 'head' && hookData.column.index === 0) {
        hookData.cell.styles.halign = 'left';
      }
      if (hookData.section === 'body' && hookData.row.index === dailyRows.length - 1) {
        hookData.cell.styles.fontStyle = 'bold';
        hookData.cell.styles.fillColor = [255, 241, 238]; // Light Coral #FFF1EE
        hookData.cell.styles.textColor = [232, 93, 79]; // Dark Coral #E85D4F
      }
    },
  });

  y = getLastTableY(doc, y + 48) + 7;

  // --- Section 4: 8-Nutrient RDA Weekly Average Intake Gap Analysis ---
  y = drawSectionHeading('4. 8-Nutrient RDA Average Intake Gap Analysis (Non-Diagnostic)', y);

  const gapRows = stats.gaps.map((g) => {
    const safeSources =
      g.suggestedFoods.length > 0
        ? sanitizePdfText(g.suggestedFoods.map((f) => f.name).join(', '))
        : 'Discuss whole-food options';
    return [
      g.label,
      `${g.intake} ${g.unit}`,
      `${g.target} ${g.unit}`,
      `${g.percentOfTarget}%`,
      g.status,
      safeSources,
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    head: [['Nutrient', 'Daily Avg', 'RDA Target', '% RDA', 'Status', 'Allergen-Safe Whole-Food Sources']],
    body: gapRows,
    headStyles: {
      fillColor: [249, 115, 96], // Primary Coral #F97360
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.6,
    },
    styles: {
      font: 'helvetica',
      fontSize: 7.6,
      cellPadding: 2.2,
      lineColor: [228, 228, 231],
      lineWidth: 0.25,
      textColor: [39, 39, 42],
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 26 },
      1: { halign: 'right', cellWidth: 21 },
      2: { halign: 'right', cellWidth: 21 },
      3: { halign: 'right', cellWidth: 15 },
      4: { cellWidth: 32 },
      5: { cellWidth: contentWidth - 115 },
    },
    didParseCell: (hookData) => {
      if (hookData.section === 'body' && hookData.column.index === 4) {
        const val = String(hookData.cell.raw || '');
        if (val === 'Dietary Intake Gap') {
          hookData.cell.styles.textColor = [202, 138, 4]; // Semantic Warning Amber
          hookData.cell.styles.fontStyle = 'bold';
        } else if (val === 'On Track') {
          hookData.cell.styles.textColor = [22, 163, 106]; // Semantic Success Green #16A36A
          hookData.cell.styles.fontStyle = 'bold';
        }
      }
    },
  });

  y = getLastTableY(doc, y + 48) + 7;

  // --- Section 5: Meal Slot Distribution & Top Frequently Logged Foods ---
  y = drawSectionHeading('5. Meal Timing Distribution & Most Frequently Logged Foods', y);

  const totalKcalAll = Math.max(1, periodLogs.reduce((s, l) => s + l.calories, 0));
  const mealRows = MEAL_ORDER.map((meal) => {
    const items = periodLogs.filter((l) => l.mealType === meal);
    const totalMealKcal = Math.round(items.reduce((s, l) => s + l.calories, 0));
    const avgPerActiveDay = Math.round(totalMealKcal / Math.max(1, stats.activeDays));
    const sharePct = periodLogs.length > 0 ? Math.round((totalMealKcal / totalKcalAll) * 100) : 0;
    return [meal, String(items.length), `${avgPerActiveDay} kcal`, `${sharePct}%`];
  });

  const foodFreq = new Map<string, { count: number; totalKcal: number; totalProtein: number }>();
  for (const entry of periodLogs) {
    const cur = foodFreq.get(entry.foodName) || { count: 0, totalKcal: 0, totalProtein: 0 };
    cur.count += 1;
    cur.totalKcal += entry.calories;
    cur.totalProtein += entry.proteinG;
    foodFreq.set(entry.foodName, cur);
  }
  const topFoods = Array.from(foodFreq.entries())
    .sort((a, b) => b[1].count - a[1].count || b[1].totalKcal - a[1].totalKcal)
    .slice(0, 5);

  const halfWidth = (contentWidth - 4) / 2;
  const sideTableStartY = y;

  autoTable(doc, {
    startY: sideTableStartY,
    margin: { left: margin, right: pageWidth - margin - halfWidth },
    tableWidth: halfWidth,
    theme: 'grid',
    head: [['Meal Slot', 'Entries', 'Avg / Day', 'Share']],
    body: mealRows,
    headStyles: { fillColor: [39, 39, 42], textColor: [255, 255, 255], fontSize: 7.4 },
    styles: { font: 'helvetica', fontSize: 7.4, cellPadding: 2, textColor: [39, 39, 42] },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
    },
  });
  const leftEndY = getLastTableY(doc, sideTableStartY + 26);

  autoTable(doc, {
    startY: sideTableStartY,
    margin: { left: margin + halfWidth + 4, right: margin },
    tableWidth: halfWidth,
    theme: 'grid',
    head: [['Top Logged Foods', 'Times', 'Avg kcal', 'Avg Prot']],
    body:
      topFoods.length > 0
        ? topFoods.map(([name, info]) => [
            sanitizePdfText(name),
            `${info.count}x`,
            `${Math.round(info.totalKcal / info.count)}`,
            `${round1(info.totalProtein / info.count)}g`,
          ])
        : [['No entries logged in this window', '-', '-', '-']],
    headStyles: { fillColor: [39, 39, 42], textColor: [255, 255, 255], fontSize: 7.4 },
    styles: { font: 'helvetica', fontSize: 7.4, cellPadding: 2, textColor: [39, 39, 42] },
    columnStyles: {
      1: { halign: 'right', cellWidth: 13 },
      2: { halign: 'right', cellWidth: 16 },
      3: { halign: 'right', cellWidth: 16 },
    },
  });
  const rightEndY = getLastTableY(doc, sideTableStartY + 26);
  y = Math.max(leftEndY, rightEndY) + 7;

  // --- Section 6: Detailed Chronological Food Log (Optional) ---
  if (options.includeMealLog) {
    y = drawSectionHeading(`6. Detailed Food & Meal Log (${periodLogs.length} Entries)`, y);

    const logRows =
      periodLogs.length > 0
        ? periodLogs.map((entry) => {
            const flagLabel =
              entry.allergenStatus === 'warning'
                ? 'Allergen Warning'
                : entry.allergenStatus === 'unverified'
                  ? 'Unverified'
                  : 'Verified Safe';
            const row = [
              formatDayColumn(entry.date),
              entry.mealType,
              sanitizePdfText(entry.foodName),
              `${entry.grams}g`,
              `${entry.calories}`,
              `${entry.proteinG}/${entry.carbsG}/${entry.fatG}`,
            ];
            if (options.includeAllergenFlags) {
              row.push(`${sanitizePdfText(entry.source)} (${flagLabel})`);
            }
            return row;
          })
        : [
            options.includeAllergenFlags
              ? ['-', '-', 'No food entries recorded during this reporting window.', '-', '-', '-', '-']
              : ['-', '-', 'No food entries recorded during this reporting window.', '-', '-', '-'],
          ];

    const logHead = options.includeAllergenFlags
      ? [['Date', 'Meal', 'Food Item', 'Portion', 'kcal', 'P / C / F (g)', 'Source & Safety']]
      : [['Date', 'Meal', 'Food Item', 'Portion', 'kcal', 'P / C / F (g)']];

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'striped',
      head: logHead,
      body: logRows,
      headStyles: {
        fillColor: [24, 24, 27],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.3,
      },
      styles: {
        font: 'helvetica',
        fontSize: 7.2,
        cellPadding: 1.9,
        textColor: [39, 39, 42],
      },
      columnStyles: options.includeAllergenFlags
        ? {
            0: { cellWidth: 25 },
            1: { cellWidth: 17 },
            2: { cellWidth: 42 },
            3: { halign: 'right', cellWidth: 15 },
            4: { halign: 'right', cellWidth: 13 },
            5: { halign: 'right', cellWidth: 25 },
            6: { cellWidth: contentWidth - 137 },
          }
        : {
            0: { cellWidth: 28 },
            1: { cellWidth: 20 },
            2: { cellWidth: contentWidth - 110 },
            3: { halign: 'right', cellWidth: 18 },
            4: { halign: 'right', cellWidth: 15 },
            5: { halign: 'right', cellWidth: 29 },
          },
      didParseCell: (hookData) => {
        if (options.includeAllergenFlags && hookData.section === 'body' && hookData.column.index === 6) {
          const text = String(hookData.cell.raw || '');
          if (text.includes('Allergen Warning')) {
            hookData.cell.styles.textColor = [185, 28, 28];
            hookData.cell.styles.fontStyle = 'bold';
          } else if (text.includes('Unverified')) {
            hookData.cell.styles.textColor = [202, 138, 4];
          }
        }
      },
    });
  }

  // --- Footer on Every Page ---
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(228, 228, 231);
    doc.setLineWidth(0.25);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(113, 113, 122);
    doc.text(
      'Non-diagnostic dietary summary based on self-logged intake. Visual scans cannot verify exact weight or trace allergens. Consult a physician or registered dietitian for medical advice.',
      margin,
      pageHeight - 8.5
    );
    doc.setFont('helvetica', 'bold');
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 8.5, { align: 'right' });
  }

  const safeSlug = profile.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'patient';
  const fileName = `nutrition-${options.days}day-clinical-report-${safeSlug}-${stats.endDate}.pdf`;
  doc.save(fileName);
  return fileName;
}

export function exportProductComparisonPdf(params: {
  profile: UserProfile;
  productA: PackagedProductData;
  productB: PackagedProductData;
  analysis: ProductComparisonAnalysis;
}): string {
  const { profile, productA, productB, analysis } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const margin = 14;
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 16;

  // Header
  doc.setFillColor(20, 32, 13);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setTextColor(181, 228, 140);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('NutriFact Analyzer - Product Comparison Report', margin, 11);
  doc.setTextColor(228, 228, 231);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const scaleLabel =
    analysis.scaleMode === 'per_100'
      ? 'Per 100 g / 100 ml'
      : analysis.scaleMode === 'per_serving'
        ? 'Per Serving'
        : 'Entire Package';
  doc.text(
    sanitizePdfText(
      `Profile: ${profile.name} (${profile.dietaryPreference} | ${profile.fitnessGoal}) | View: ${scaleLabel}`
    ),
    margin,
    18.5
  );

  y = 33;
  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(sanitizePdfText(analysis.headline), margin, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const recLines = doc.splitTextToSize(sanitizePdfText(analysis.finalRecommendation), pageWidth - margin * 2);
  doc.text(recLines, margin, y);
  y += recLines.length * 4.5 + 4;

  // Nutrient table
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    headStyles: { fillColor: [46, 88, 19], textColor: [255, 255, 255], fontSize: 8.5 },
    bodyStyles: { fontSize: 8, textColor: [39, 39, 42] },
    head: [
      [
        'Nutrient',
        sanitizePdfText(`Product A: ${productA.name}`),
        sanitizePdfText(`Product B: ${productB.name}`),
        'Difference (B - A)',
      ],
    ],
    body: [
      ...analysis.rows.map((r) => [
        `${r.label} (${r.unit})`,
        r.valueA === null ? 'N/A' : `${r.valueA}`,
        r.valueB === null ? 'N/A' : `${r.valueB}`,
        r.difference === null
          ? 'N/A'
          : `${r.difference > 0 ? '+' : ''}${r.difference} ${r.unit}`,
      ]),
      [
        'Serving Size',
        productA.servingSizeValue ? `${productA.servingSizeValue} ${productA.servingSizeUnit}` : 'N/A',
        productB.servingSizeValue ? `${productB.servingSizeValue} ${productB.servingSizeUnit}` : 'N/A',
        '-',
      ],
      [
        'Net Quantity',
        productA.netQuantityValue ? `${productA.netQuantityValue} ${productA.netQuantityUnit}` : 'N/A',
        productB.netQuantityValue ? `${productB.netQuantityValue} ${productB.netQuantityUnit}` : 'N/A',
        '-',
      ],
      [
        'Price (INR)',
        productA.priceInr !== null ? `Rs. ${productA.priceInr}` : 'N/A',
        productB.priceInr !== null ? `Rs. ${productB.priceInr}` : 'N/A',
        productA.priceInr !== null && productB.priceInr !== null
          ? `Rs. ${Math.round((productB.priceInr - productA.priceInr) * 10) / 10}`
          : 'N/A',
      ],
    ],
  });

  y = getLastTableY(doc, y + 60) + 8;

  if (analysis.whyWinner.length > 0 || analysis.considerations.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('Key Highlights & Trade-Offs', margin, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    for (const item of analysis.whyWinner) {
      doc.text(sanitizePdfText(`+ ${item}`), margin, y);
      y += 4.5;
    }
    for (const item of analysis.considerations) {
      doc.text(sanitizePdfText(`! ${item}`), margin, y);
      y += 4.5;
    }
  }

  const fileName = `product-comparison-${Date.now()}.pdf`;
  doc.save(fileName);
  return fileName;
}
