import { setDefaultOptions } from "date-fns";
import { ko } from "date-fns/locale";

// HyCalendar shows dates in Korean. Importing this module makes every
// date-fns `format`/`formatDistance` call default to the ko locale.
setDefaultOptions({ locale: ko });
