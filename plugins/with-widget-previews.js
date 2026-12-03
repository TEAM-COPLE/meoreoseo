const fs = require('fs');
const path = require('path');
const { withFinalizedMod } = require('expo/config-plugins');

function toAndroidResourceName(name) {
  const resourceName = name
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^A-Za-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
  return /^[a-z]/.test(resourceName) ? resourceName : `widget_${resourceName}`;
}

const COLORS_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <!-- Dark widget preview palette (monochrome obsidian) -->
  <color name="widget_dark_bg">#0E0E11</color>
  <color name="widget_dark_surface">#1A1A20</color>
  <color name="widget_dark_border">#26262E</color>
  <color name="widget_dark_text">#FFFFFF</color>
  <color name="widget_dark_text_secondary">#8E8E9A</color>
  <color name="widget_dark_tint">#FFFFFF</color>
  <color name="widget_dark_tint_soft">#24242C</color>
  <color name="widget_dark_on_tint">#0E0E11</color>
  <color name="widget_dark_warm">#FBBF24</color>
  <color name="widget_dark_success">#4ADE80</color>
  <color name="widget_dark_danger">#FF6B78</color>

  <!-- Light widget preview palette (clean white) -->
  <color name="widget_light_bg">#FFFFFF</color>
  <color name="widget_light_surface">#F4F4F7</color>
  <color name="widget_light_border">#E2E2E8</color>
  <color name="widget_light_text">#111114</color>
  <color name="widget_light_text_secondary">#6E6E7A</color>
  <color name="widget_light_tint">#111114</color>
  <color name="widget_light_tint_soft">#EFEFF4</color>
  <color name="widget_light_on_tint">#FFFFFF</color>
  <color name="widget_light_warm">#D97706</color>
  <color name="widget_light_success">#0E9F6E</color>
  <color name="widget_light_danger">#DC263F</color>
</resources>
`;

const DRAWABLES = {
  'widget_preview_bg.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@color/widget_bg" />
  <stroke android:width="1dp" android:color="@color/widget_border" />
  <corners android:radius="20dp" />
</shape>
`,
  'widget_preview_surface.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@color/widget_surface" />
  <corners android:radius="10dp" />
</shape>
`,
  'widget_preview_tint_pill.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@color/widget_tint_soft" />
  <corners android:radius="99dp" />
</shape>
`,
  'widget_preview_check_empty.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@color/widget_bg" />
  <corners android:radius="6dp" />
</shape>
`,
  'widget_preview_check_done.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@color/widget_tint" />
  <corners android:radius="6dp" />
</shape>
`,
  'widget_preview_circle_done.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="oval">
  <solid android:color="@color/widget_success" />
</shape>
`,
  'widget_preview_circle_empty.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="oval">
  <solid android:color="@color/widget_bg" />
</shape>
`,
  'widget_preview_bar_tint.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@color/widget_tint" />
  <corners android:radius="99dp" />
</shape>
`,
  'widget_preview_dot_tint.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="oval">
  <solid android:color="@color/widget_tint" />
</shape>
`,
  'widget_preview_dot_warm.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="oval">
  <solid android:color="@color/widget_warm" />
</shape>
`,
  'widget_preview_dot_success.xml': `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="oval">
  <solid android:color="@color/widget_success" />
</shape>
`,
};

const PREVIEW_LAYOUTS = {
  RoutinesWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:background="@drawable/widget_preview_bg"
  android:padding="12dp">

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_warm" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="하루 루틴" android:textColor="@color/widget_text" android:textSize="14sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="2/4" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="9dp" android:paddingVertical="4dp" android:text="+ 추가" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="8dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="7dp">
    <TextView android:layout_width="18dp" android:layout_height="18dp" android:background="@drawable/widget_preview_check_done" android:gravity="center" android:text="✓" android:textColor="#FFFFFF" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:text="07:00" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:layout_weight="1" android:maxLines="1" android:text="기상 · 물 한 잔" android:textColor="@color/widget_text_secondary" android:textSize="12sp" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="5dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="7dp">
    <TextView android:layout_width="18dp" android:layout_height="18dp" android:background="@drawable/widget_preview_check_empty" android:gravity="center" android:text="" android:textSize="11sp" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:text="09:00" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:layout_weight="1" android:maxLines="1" android:text="오전 집중 공부" android:textColor="@color/widget_text" android:textSize="12sp" />
  </LinearLayout>
</LinearLayout>
`,
  TodoWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:background="@drawable/widget_preview_bg"
  android:padding="14dp">

  <LinearLayout
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:gravity="center_vertical"
    android:orientation="horizontal">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="할 일" android:textColor="@color/widget_text" android:textSize="15sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="3개 남음" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="9dp" android:paddingVertical="4dp" android:text="+ 추가" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="10dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <TextView android:layout_width="18dp" android:layout_height="18dp" android:background="@drawable/widget_preview_check_empty" android:gravity="center" android:text="" android:textSize="11sp" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="장보기 (우유, 계란)" android:textColor="@color/widget_text" android:textSize="13sp" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="6dp" android:paddingVertical="2dp" android:text="오늘" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="6dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <TextView android:layout_width="18dp" android:layout_height="18dp" android:background="@drawable/widget_preview_check_done" android:gravity="center" android:text="✓" android:textColor="#FFFFFF" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="운동 30분" android:textColor="@color/widget_text_secondary" android:textSize="13sp" />
  </LinearLayout>
</LinearLayout>
`,
  EventsWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:background="@drawable/widget_preview_bg"
  android:padding="14dp">

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_warm" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="일정" android:textColor="@color/widget_text" android:textSize="15sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="2건" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="9dp" android:paddingVertical="4dp" android:text="+ 추가" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="10dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
    <LinearLayout android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:orientation="vertical">
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="팀 주간 미팅" android:textColor="@color/widget_text" android:textSize="13sp" android:textStyle="bold" />
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="10:00 – 11:00" android:textColor="@color/widget_text_secondary" android:textSize="11sp" />
    </LinearLayout>
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="6dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
    <LinearLayout android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:orientation="vertical">
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="치과 예약" android:textColor="@color/widget_text" android:textSize="13sp" android:textStyle="bold" />
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="15:30" android:textColor="@color/widget_text_secondary" android:textSize="11sp" />
    </LinearLayout>
  </LinearLayout>
</LinearLayout>
`,
  NotesWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:background="@drawable/widget_preview_bg"
  android:padding="14dp">

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="메모" android:textColor="@color/widget_text" android:textSize="15sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="2개" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="9dp" android:paddingVertical="4dp" android:text="+ 새 메모" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="10dp" android:background="@drawable/widget_preview_surface" android:orientation="vertical" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:orientation="horizontal">
      <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:maxLines="1" android:text="📌 이번 주 목표" android:textColor="@color/widget_text" android:textSize="13sp" android:textStyle="bold" />
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="오늘" android:textColor="@color/widget_text_secondary" android:textSize="10sp" />
    </LinearLayout>
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:maxLines="1" android:text="매일 물 2L 마시기, 책 20페이지 읽기" android:textColor="@color/widget_text_secondary" android:textSize="11sp" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="6dp" android:background="@drawable/widget_preview_surface" android:orientation="vertical" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:orientation="horizontal">
      <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:maxLines="1" android:text="아이디어 메모" android:textColor="@color/widget_text" android:textSize="13sp" android:textStyle="bold" />
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="어제" android:textColor="@color/widget_text_secondary" android:textSize="10sp" />
    </LinearLayout>
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:maxLines="1" android:text="주말 나들이 준비물 체크리스트" android:textColor="@color/widget_text_secondary" android:textSize="11sp" />
  </LinearLayout>
</LinearLayout>
`,
  HabitsWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:background="@drawable/widget_preview_bg"
  android:padding="14dp">

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_success" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="습관" android:textColor="@color/widget_text" android:textSize="15sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="2/3" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="9dp" android:paddingVertical="4dp" android:text="+ 추가" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="10dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <TextView android:layout_width="18dp" android:layout_height="18dp" android:background="@drawable/widget_preview_circle_done" android:gravity="center" android:text="✓" android:textColor="#FFFFFF" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="아침 스트레칭" android:textColor="@color/widget_text_secondary" android:textSize="13sp" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="🔥 7일" android:textColor="@color/widget_warm" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="6dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <TextView android:layout_width="18dp" android:layout_height="18dp" android:background="@drawable/widget_preview_circle_empty" android:gravity="center" android:text="" android:textSize="11sp" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="영단어 10개" android:textColor="@color/widget_text" android:textSize="13sp" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="🔥 4일" android:textColor="@color/widget_warm" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>
</LinearLayout>
`,
  DashboardWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:background="@drawable/widget_preview_bg"
  android:padding="14dp">

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:layout_weight="1" android:text="멀어서 · 오늘" android:textColor="@color/widget_text" android:textSize="15sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="할 일 2 · 일정 2" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="8dp" android:orientation="horizontal">
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="+ 할 일" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="5dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="+ 일정" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="5dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="▶ 공부" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="5dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="+ 메모" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="8dp" android:background="@drawable/widget_preview_surface" android:orientation="vertical" android:padding="10dp">
    <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:orientation="horizontal">
      <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:text="할 일" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="2개 남음" android:textColor="@color/widget_text_secondary" android:textSize="10sp" />
    </LinearLayout>
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginTop="4dp" android:text="☐ 장보기 (우유, 계란)" android:textColor="@color/widget_text" android:textSize="12sp" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginTop="2dp" android:text="☐ 회의 자료 정리" android:textColor="@color/widget_text" android:textSize="12sp" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="6dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="일정 (2)" android:textColor="@color/widget_warm" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="10:00 팀 주간 미팅" android:textColor="@color/widget_text" android:textSize="12sp" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="6dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="8dp">
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="습관 (2/3)" android:textColor="@color/widget_success" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="✓ 아침 스트레칭" android:textColor="@color/widget_text" android:textSize="12sp" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="6dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="7dp">
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="루틴 (2/4)" android:textColor="@color/widget_warm" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="○ 09:00 오전 집중 공부" android:textColor="@color/widget_text" android:textSize="12sp" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="6dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="7dp">
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="공부" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="2시간 15분" android:textColor="@color/widget_text" android:textSize="12sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="목표 75%" android:textColor="@color/widget_text_secondary" android:textSize="10sp" />
  </LinearLayout>
</LinearLayout>
`,
  StudyWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:background="@drawable/widget_preview_bg"
  android:padding="14dp">

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="공부 타이머" android:textColor="@color/widget_text" android:textSize="15sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:layout_weight="1" android:text="🔥 6일" android:textColor="@color/widget_warm" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="9dp" android:paddingVertical="4dp" android:text="▶ 시작" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="8dp" android:background="@drawable/widget_preview_surface" android:orientation="vertical" android:paddingHorizontal="12dp" android:paddingVertical="10dp">
    <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
      <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:text="2시간 15분" android:textColor="@color/widget_text" android:textSize="18sp" android:textStyle="bold" />
      <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="목표 3시간 · 75%" android:textColor="@color/widget_text_secondary" android:textSize="11sp" android:textStyle="bold" />
    </LinearLayout>
    <ImageView android:layout_width="160dp" android:layout_height="6dp" android:layout_marginTop="6dp" android:background="@drawable/widget_preview_bar_tint" />
  </LinearLayout>

  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="8dp" android:orientation="horizontal">
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="9dp" android:paddingVertical="5dp" android:text="✈️ 비행기" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="9dp" android:paddingVertical="5dp" android:text="🚀 우주선" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  </LinearLayout>
</LinearLayout>
`,
  RoutinesCompactWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:gravity="center_vertical"
  android:orientation="horizontal"
  android:background="@drawable/widget_preview_bg"
  android:paddingHorizontal="12dp"
  android:paddingVertical="8dp">
  <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_warm" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="루틴" android:textColor="@color/widget_text" android:textSize="14sp" android:textStyle="bold" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="2/4" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="09:00 오전 집중 공부" android:textColor="@color/widget_text_secondary" android:textSize="12sp" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="+ 추가" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
</LinearLayout>
`,
  TodoCompactWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:gravity="center_vertical"
  android:orientation="horizontal"
  android:background="@drawable/widget_preview_bg"
  android:paddingHorizontal="12dp"
  android:paddingVertical="8dp">
  <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="할 일" android:textColor="@color/widget_text" android:textSize="14sp" android:textStyle="bold" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="3개" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="장보기 (우유, 계란)" android:textColor="@color/widget_text_secondary" android:textSize="12sp" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="+ 추가" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
</LinearLayout>
`,
  EventsCompactWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:gravity="center_vertical"
  android:orientation="horizontal"
  android:background="@drawable/widget_preview_bg"
  android:paddingHorizontal="12dp"
  android:paddingVertical="8dp">
  <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_warm" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="일정" android:textColor="@color/widget_text" android:textSize="14sp" android:textStyle="bold" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="2건" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="10:00 팀 주간 미팅" android:textColor="@color/widget_text_secondary" android:textSize="12sp" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="+ 추가" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
</LinearLayout>
`,
  NotesCompactWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:gravity="center_vertical"
  android:orientation="horizontal"
  android:background="@drawable/widget_preview_bg"
  android:paddingHorizontal="12dp"
  android:paddingVertical="8dp">
  <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="메모" android:textColor="@color/widget_text" android:textSize="14sp" android:textStyle="bold" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="2개" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="이번 주 목표" android:textColor="@color/widget_text_secondary" android:textSize="12sp" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="+ 새 메모" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
</LinearLayout>
`,
  HabitsCompactWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:gravity="center_vertical"
  android:orientation="horizontal"
  android:background="@drawable/widget_preview_bg"
  android:paddingHorizontal="12dp"
  android:paddingVertical="8dp">
  <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_success" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="습관" android:textColor="@color/widget_text" android:textSize="14sp" android:textStyle="bold" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="2/3" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="영단어 10개" android:textColor="@color/widget_text_secondary" android:textSize="12sp" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="8dp" android:paddingVertical="4dp" android:text="+ 추가" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
</LinearLayout>
`,
  StudyCompactWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:gravity="center_vertical"
  android:orientation="horizontal"
  android:background="@drawable/widget_preview_bg"
  android:paddingHorizontal="12dp"
  android:paddingVertical="8dp">
  <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="공부" android:textColor="@color/widget_text" android:textSize="14sp" android:textStyle="bold" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:text="2시간 15분" android:textColor="@color/widget_text" android:textSize="14sp" android:textStyle="bold" />
  <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:layout_weight="1" android:text="75%" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="9dp" android:paddingVertical="4dp" android:text="▶ 시작" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
</LinearLayout>
`,
  DashboardCompactWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:gravity="center_vertical"
  android:orientation="horizontal"
  android:background="@drawable/widget_preview_bg"
  android:paddingHorizontal="10dp"
  android:paddingVertical="8dp">
  <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:text="오늘" android:textColor="@color/widget_text" android:textSize="13sp" android:textStyle="bold" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="3dp" android:text="할 일 2" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="5dp" android:background="@drawable/widget_preview_surface" android:paddingHorizontal="7dp" android:paddingVertical="3dp" android:text="일정 2" android:textColor="@color/widget_warm" android:textSize="11sp" android:textStyle="bold" />
  <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:layout_marginStart="5dp" android:background="@drawable/widget_preview_surface" android:paddingHorizontal="7dp" android:paddingVertical="3dp" android:text="루틴 2/4" android:textColor="@color/widget_success" android:textSize="11sp" android:textStyle="bold" />
</LinearLayout>
`,
  DashboardMediumWidget: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:background="@drawable/widget_preview_bg"
  android:padding="12dp">
  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">
    <ImageView android:layout_width="8dp" android:layout_height="8dp" android:background="@drawable/widget_preview_dot_tint" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="6dp" android:layout_weight="1" android:text="멀어서 · 오늘" android:textColor="@color/widget_text" android:textSize="14sp" android:textStyle="bold" />
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:background="@drawable/widget_preview_tint_pill" android:paddingHorizontal="7dp" android:paddingVertical="2dp" android:text="루틴 2/4 · 2시간 15분" android:textColor="@color/widget_tint" android:textSize="10sp" android:textStyle="bold" />
  </LinearLayout>
  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="8dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="6dp">
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="할 일 (2)" android:textColor="@color/widget_tint" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="장보기 (우유, 계란)" android:textColor="@color/widget_text" android:textSize="12sp" />
  </LinearLayout>
  <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="6dp" android:background="@drawable/widget_preview_surface" android:gravity="center_vertical" android:orientation="horizontal" android:paddingHorizontal="10dp" android:paddingVertical="6dp">
    <TextView android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="일정 (2)" android:textColor="@color/widget_warm" android:textSize="11sp" android:textStyle="bold" />
    <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_marginStart="8dp" android:layout_weight="1" android:maxLines="1" android:text="10:00 팀 주간 미팅" android:textColor="@color/widget_text" android:textSize="12sp" />
  </LinearLayout>
</LinearLayout>
`,
};

function createBaseWidgetProviderKt(androidPackage, scheme) {
  return `package ${androidPackage}

import android.content.Context
import android.content.Intent
import android.net.Uri
import expo.modules.widgets.ExpoWidgetsAppWidgetProvider

/**
 * Android 홈 화면 위젯에서 "open:..." 버튼을 눌렀을 때 앱을 포그라운드로 실행하고
 * 해당 Expo Router 딥링크(${scheme}://...)로 즉시 이동한다.
 * (expo-widgets 기본 브로드캐스트만으로는 백그라운드/종료 상태에서 앱이 열리지 않는다.)
 */
open class MeoreoseoWidgetProvider(
  widgetName: String
) : ExpoWidgetsAppWidgetProvider(widgetName) {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == WIDGET_INTERACTION_ACTION) {
      val target = intent.getStringExtra(WIDGET_INTERACTION_TARGET_EXTRA)
      if (target != null && target.startsWith("open:")) {
        if (openAppRoute(context, target.removePrefix("open:"))) {
          return
        }
      }
    }
    super.onReceive(context, intent)
  }

  private fun isAllowedRoute(rawRoute: String): Boolean {
    if (!rawRoute.startsWith("/")) return false
    if (rawRoute == "/") return true
    val parts = rawRoute.split("?", limit = 2)
    val path = parts[0]
    val query = if (parts.size == 2) parts[1] else null
    if (query != null && !QUERY_REGEX.matches(query)) return false
    return path in ALLOWED_EXACT_PATHS || NOTE_PATH_REGEX.matches(path)
  }

  private fun openAppRoute(context: Context, rawRoute: String): Boolean {
    if (!isAllowedRoute(rawRoute)) return false

    val nonce = System.currentTimeMillis()
    val normalizedRoute = when {
      rawRoute.startsWith("/note/preview-") -> "/notes"
      rawRoute == "/note/new" -> "/note/new?t=$nonce"
      rawRoute.contains("add=1") -> rawRoute.replace("add=1", "add=$nonce")
      rawRoute.contains("launch=") -> "$rawRoute&t=$nonce"
      else -> rawRoute
    }

    val pathWithoutLeadingSlash = normalizedRoute.removePrefix("/")
    val uriString = if (pathWithoutLeadingSlash.isEmpty()) {
      "${scheme}://"
    } else {
      "${scheme}://$pathWithoutLeadingSlash"
    }

    val launchIntent = Intent(Intent.ACTION_VIEW, Uri.parse(uriString)).apply {
      setPackage(context.packageName)
      addFlags(
        Intent.FLAG_ACTIVITY_NEW_TASK or
          Intent.FLAG_ACTIVITY_CLEAR_TOP or
          Intent.FLAG_ACTIVITY_SINGLE_TOP
      )
    }

    return try {
      context.startActivity(launchIntent)
      true
    } catch (_: Exception) {
      val fallback = context.packageManager.getLaunchIntentForPackage(context.packageName)
      if (fallback != null) {
        fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        runCatching { context.startActivity(fallback) }.isSuccess
      } else {
        false
      }
    }
  }

  companion object {
    private const val WIDGET_INTERACTION_ACTION = "expo.modules.widgets.ACTION_WIDGET_INTERACTION"
    private const val WIDGET_INTERACTION_TARGET_EXTRA = "expo.modules.widgets.extra.TARGET"
    private val ALLOWED_EXACT_PATHS = setOf(
      "/todos",
      "/calendar",
      "/notes",
      "/habits",
      "/study",
      "/routines",
      "/settings"
    )
    private val NOTE_PATH_REGEX = Regex("^/note/[A-Za-z0-9_-]+$")
    private val QUERY_REGEX = Regex("^[A-Za-z0-9=&_-]+$")
  }
}
`;
}

module.exports = function withWidgetPreviews(config) {
  return withFinalizedMod(config, [
    'android',
    async (modConfig) => {
      const platformRoot = modConfig.modRequest.platformProjectRoot;
      const resRoot = path.join(platformRoot, 'app/src/main/res');
      const valuesDir = path.join(resRoot, 'values');
      const valuesNightDir = path.join(resRoot, 'values-night');
      const drawableDir = path.join(resRoot, 'drawable');
      const layoutDir = path.join(resRoot, 'layout');
      const xmlDir = path.join(resRoot, 'xml');

      fs.mkdirSync(valuesDir, { recursive: true });
      fs.mkdirSync(valuesNightDir, { recursive: true });
      fs.mkdirSync(drawableDir, { recursive: true });
      fs.mkdirSync(layoutDir, { recursive: true });

      fs.writeFileSync(path.join(valuesDir, 'widget_preview_colors.xml'), COLORS_XML);
      // 이전 단일 테마 파일이 남아 있으면 정리
      const legacyNightColors = path.join(valuesNightDir, 'widget_preview_colors.xml');
      if (fs.existsSync(legacyNightColors)) {
        fs.unlinkSync(legacyNightColors);
      }

      for (const theme of ['dark', 'light']) {
        for (const [fileName, content] of Object.entries(DRAWABLES)) {
          const themedFileName = fileName.replace('widget_preview_', `widget_preview_${theme}_`);
          const themedContent = content.replaceAll('@color/widget_', `@color/widget_${theme}_`);
          fs.writeFileSync(path.join(drawableDir, themedFileName), themedContent);
        }
      }

      for (const [baseWidgetName, baseLayoutXml] of Object.entries(PREVIEW_LAYOUTS)) {
        const variants = [
          { widgetName: baseWidgetName, theme: 'dark' },
          { widgetName: baseWidgetName.replace(/Widget$/, 'LightWidget'), theme: 'light' },
        ];
        for (const { widgetName, theme } of variants) {
          const snake = toAndroidResourceName(widgetName);
          const previewLayoutName = `widget_preview_${snake}`;
          const themedLayout = baseLayoutXml
            .replaceAll('@color/widget_', `@color/widget_${theme}_`)
            .replaceAll('@drawable/widget_preview_', `@drawable/widget_preview_${theme}_`)
            .replaceAll('android:textColor="#FFFFFF"', `android:textColor="@color/widget_${theme}_on_tint"`);
          fs.writeFileSync(path.join(layoutDir, `${previewLayoutName}.xml`), themedLayout);

          const infoPath = path.join(xmlDir, `${snake}_info.xml`);
          if (fs.existsSync(infoPath)) {
            let infoXml = fs.readFileSync(infoPath, 'utf8');
            const isDashboard = baseWidgetName === 'DashboardWidget';
            const isCompact = baseWidgetName.endsWith('CompactWidget');
            const minResizeAttrs = isDashboard
              ? '\n  android:minResizeWidth="220dp"\n  android:minResizeHeight="180dp"'
              : isCompact
                ? '\n  android:minResizeWidth="180dp"\n  android:minResizeHeight="40dp"'
                : '\n  android:minResizeWidth="180dp"\n  android:minResizeHeight="100dp"';
            if (!infoXml.includes('android:minResizeHeight=')) {
              infoXml = infoXml.replace(
                'android:initialLayout="@layout/expo_widgets_initial_layout"',
                `android:initialLayout="@layout/expo_widgets_initial_layout"${minResizeAttrs}`,
              );
            }
            if (!infoXml.includes('android:previewLayout=')) {
              infoXml = infoXml.replace(
                'android:initialLayout="@layout/expo_widgets_initial_layout"',
                `android:initialLayout="@layout/expo_widgets_initial_layout"\n  android:previewLayout="@layout/${previewLayoutName}"`,
              );
            }
            fs.writeFileSync(infoPath, infoXml);
          }
        }
      }

      // Android 위젯 버튼("open:...") 클릭 시 앱을 포그라운드로 실행하고 딥링크로 이동하도록
      // 공통 베이스 Provider(MeoreoseoWidgetProvider)를 생성하고 모든 *WidgetProvider.kt에 적용한다.
      const androidPackage =
        (modConfig.android && modConfig.android.package) || 'com.meoreoseo.app';
      const schemeRaw = modConfig.scheme;
      const scheme = Array.isArray(schemeRaw)
        ? schemeRaw[0] || 'meoreoseo'
        : typeof schemeRaw === 'string' && schemeRaw.length > 0
          ? schemeRaw
          : 'meoreoseo';
      const packageDir = path.join(
        platformRoot,
        'app/src/main/java',
        ...androidPackage.split('.'),
      );
      if (fs.existsSync(packageDir)) {
        fs.writeFileSync(
          path.join(packageDir, 'MeoreoseoWidgetProvider.kt'),
          createBaseWidgetProviderKt(androidPackage, scheme),
        );
        for (const entry of fs.readdirSync(packageDir)) {
          if (!entry.endsWith('WidgetProvider.kt') || entry === 'MeoreoseoWidgetProvider.kt') {
            continue;
          }
          const providerPath = path.join(packageDir, entry);
          const content = fs.readFileSync(providerPath, 'utf8');
          if (content.includes('ExpoWidgetsAppWidgetProvider(')) {
            const updated = content
              .replace(/import expo\.modules\.widgets\.ExpoWidgetsAppWidgetProvider\r?\n\r?\n?/, '')
              .replace(/ExpoWidgetsAppWidgetProvider\(/g, 'MeoreoseoWidgetProvider(');
            fs.writeFileSync(providerPath, updated);
          }
        }
      }

      return modConfig;
    },
  ]);
};
